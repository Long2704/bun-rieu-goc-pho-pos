from openpyxl import load_workbook
w=load_workbook('/workspace/artifacts/Bao-cao-Excel-theo-mau.xlsx')
s=w.worksheets[0]
assert s.title=='Bán hàng theo giờ' and s.max_column==11
def check_layout(sheet):
    assert sheet['A1'].value=='Khung giờ' and sheet.freeze_panes=='B2'
    assert not sheet.auto_filter.ref and not sheet.merged_cells.ranges
    assert sheet.cell(sheet.max_row,1).value=='Chênh lệch giá menu / hóa đơn'
    assert sheet.print_title_rows.replace('$','')=='1:1'
check_layout(s)
assert w.sheetnames==['Bán hàng theo giờ']
rows=list(s.values)
find=lambda label:next(r for r in rows if r[0]==label)
assert find('TỔNG MÓN CHÍNH')[8]==7
assert find('Mang về (tô)')[8]==3
assert find('Số lượng bill')[8]==4
assert find('Chả ốc (Tặng)')[8]==3
assert find('Bún riêu truyền thống')[8:]==(3,58000,174000)
assert find('Chênh lệch giá menu / hóa đơn')[10]==-2000
assert find('TỔNG MÓN CHÍNH')[10]==sum(r[10] for r in rows[1:9])
assert s['I1'].value=='Tổng cộng' and s['J1'].value=='Giá' and s['K1'].value=='Thành tiền'
assert s['A1'].fill.fgColor.rgb=='FF135B88'
o=load_workbook('/tmp/revenue-reference-outside.xlsx').worksheets[0]
check_layout(o)
assert o.max_column==12 and o['I1'].value=='Ngoài khung'
e=load_workbook('/tmp/revenue-reference-empty.xlsx').worksheets[0]
check_layout(e)
assert e['A2'].value=='Bún riêu truyền thống' and e['J2'].value==58000 and e['I2'].value is None
assert all(c.value is None for row in e['B2:I13'] for c in row)
assert e['K2'].value==0 and s['B2'].value==2
print('PASS independent reference XLSX: compact header and no filter, all menu rows, 7 slots, main-only blue totals, exact gift, takeaway bowls, bill counts, menu price math and historical reconciliation, outside/empty.')

t=load_workbook('/tmp/revenue-reference-selected-time.xlsx');assert t.sheetnames==['Bán hàng theo giờ'];check_layout(t.active)
