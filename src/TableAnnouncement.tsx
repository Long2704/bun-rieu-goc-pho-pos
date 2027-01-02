import POSIcon from './pos/POSIcon';
import {useLayoutEffect, useRef, useState} from 'react';
import ConfirmDialog from './ConfirmDialog';
import PosIcon from './PosIcon';
import {supabase} from './supabase';
import './table-announcement.css';

type Announcement = {message: string; enabled: boolean; revision: number};
const maxLength = 240;

function readAnnouncement(value: unknown): Announcement | undefined {
  const notice = value as Partial<Announcement> | null;
  if (!notice || typeof notice.message !== 'string' || typeof notice.enabled !== 'boolean' ||
      typeof notice.revision !== 'number' || !Number.isInteger(notice.revision) || notice.revision < 0) {
    return undefined;
  }
  return {message: notice.message, enabled: notice.enabled, revision: notice.revision};
}

function AnnouncementMessage({message}: {message: string}) {
  const text = useRef<HTMLSpanElement>(null);
  const [canExpand, setCanExpand] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useLayoutEffect(() => {
    const element = text.current;
    if (!element) return;
    const measure = () => {
      const lineHeight = Number.parseFloat(getComputedStyle(element).lineHeight);
      setCanExpand(element.scrollHeight > Math.ceil(lineHeight * 2));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return <div className="table-announcement-message" role="status" aria-label="Thông báo">
    <button type="button" className="table-announcement-read"
      disabled={!canExpand}
      aria-expanded={canExpand ? expanded : undefined}
      onClick={() => setExpanded(value => !value)}>
      <PosIcon name="bell"/>
      <span ref={text}>{message}</span>
      {canExpand && <PosIcon name="chevron"/>}
    </button>
  </div>;
}

export default function TableAnnouncement({value, canManage, online, visible}: {
  value: unknown; canManage: boolean; online: boolean; visible: boolean;
}) {
  const [saved, setSaved] = useState<Announcement>();
  const [draft, setDraft] = useState<Announcement>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef(false);
  const remote = readAnnouncement(value);
  const notice = saved && remote && saved.revision > remote.revision ? saved : remote;

  const stale = !!draft && !!notice && draft.revision !== notice.revision;
  async function save() {
    if (!supabase || !canManage || !online || !draft || stale || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await supabase.rpc('save_pos_announcement', {
        p_message: draft.message.trim(),
        p_enabled: draft.enabled,
        p_expected_revision: draft.revision,
      });
      if (result.error) {
        setError(['PT409','40001'].includes(result.error.code)
          ? 'Thông báo đã thay đổi trên thiết bị khác. Đóng và mở lại để xem nội dung mới.'
          : result.error.code === '42501'
            ? 'Tài khoản không còn quyền quản lý thông báo.'
            : 'Chưa xác nhận được cập nhật. Vui lòng kiểm tra kết nối rồi thử lại.');
        return;
      }
      const next = readAnnouncement(result.data);
      if (!next) throw new Error('Dữ liệu thông báo không hợp lệ.');
      setSaved(next);
      setDraft(undefined);
    } catch {
      setError('Chưa xác nhận được cập nhật. Vui lòng kiểm tra kết nối rồi thử lại.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  if (!visible) return null;

  return <>
    {(notice?.enabled || canManage && notice) && <div className={`table-announcement${notice.enabled ? ' is-enabled' : ''}`}>
      {notice.enabled && <AnnouncementMessage key={notice.message} message={notice.message}/>}
      {canManage && <button type="button" className="table-announcement-edit" aria-haspopup="dialog"
        aria-label={notice.enabled ? 'Chỉnh sửa thông báo' : 'Thông báo'}
        onClick={() => {setError(''); setDraft(notice);}}>
        {notice.enabled ? <><POSIcon name="note"/>Sửa</> : <><PosIcon name="bell"/>Thông báo</>}
      </button>}
    </div>}
    {canManage && draft && <ConfirmDialog open title="Thông báo" danger={false} busy={busy}
      className="table-announcement-dialog" cancelLabel="Đóng" confirmLabel="Lưu"
      error={stale ? 'Thông báo đã thay đổi trên thiết bị khác. Đóng và mở lại để xem nội dung mới.' : error}
      confirmDisabled={!online || !notice || stale || draft.enabled && !draft.message.trim() ||
        draft.enabled === notice.enabled && draft.message.trim() === notice.message}
      onConfirm={() => void save()} onClose={() => setDraft(undefined)}>
      <label>Nội dung thông báo
        <textarea rows={4} maxLength={maxLength} value={draft.message} disabled={busy}
          onChange={event => setDraft({...draft, message: event.target.value})}/>
      </label>
      <fieldset disabled={busy}>
        <legend>Hiển thị trên sơ đồ bàn</legend>
        <label><input type="radio" name="announcement-state" checked={draft.enabled}
          onChange={() => setDraft({...draft, enabled: true})}/> Bật</label>
        <label><input type="radio" name="announcement-state" checked={!draft.enabled}
          onChange={() => setDraft({...draft, enabled: false})}/> Tắt</label>
      </fieldset>
    </ConfirmDialog>}
  </>;
}
