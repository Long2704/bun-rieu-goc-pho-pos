// Silhouette and detail share the same 24px grid and inherit the active tab color.
const icons = {
 service: ['M3 16a9 9 0 0 1 18 0ZM2 19h20l-2 2H4Z','M12 7V4m-1.5 0h3M7 13a5 5 0 0 1 3-3'],
 kitchen: ['M5 14a4.6 4.6 0 0 1 2-9 5.8 5.8 0 0 1 10 0 4.6 4.6 0 0 1 2 9v6a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20Z','M5 17.5h14M9 14l-.6-3m6.6 3 .6-3'],
 cup: ['M5 7h14l-1.6 13a2 2 0 0 1-2 1.5H8.6a2 2 0 0 1-2-1.5Z','M3.5 7h17M12 7l1.5-4 4-1M6 13q3-2 6 0t6 0'],
 manage: ['M3 5q0-2 2-2h4v6H3ZM15 3h4q2 0 2 2v4h-6ZM3 15h6v6H5q-2 0-2-2Z','M17.8 13.8v8m-4-4h8'],
 report: ['M3 14h4v7H3ZM10 10h4v11h-4ZM17 6h4v15h-4Z','M3 9l5-5 3 1.5L16 2'],
 invoice: ['M5 4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v18l-3.5-2-3.5 2-3.5-2L5 22Z','M9 7h6m-6 4h6m-6 4h3'],
 audit: ['M3.5 8A9.5 9.5 0 1 1 3 15','M3 3.5V9h5.5M12 7v5l3.5 2'],
 book: ['M6 2.5h12a1.5 1.5 0 0 1 1.5 1.5v13H7a2.25 2.25 0 0 0 0 4.5H20M4.75 19.25V4q0-1.5 1.25-1.5Z','M18 17v4M9 6v3q1.5 2 3 0V6m-1.5 4v3.5M15.5 6q-2 2-1.4 4h1.4v3.5V6'],
 tables: ['M4 9 6 4h12l2 5a1.5 1.5 0 0 1-1.4 2H5.4A1.5 1.5 0 0 1 4 9Z','M7 11 4.5 21M17 11l2.5 10M6 16h12'],
 employees: ['M12.5 7.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 20a6.5 6 0 0 1 13 0v1H2Z','M16 4a3.7 3.7 0 0 1 0 7.2M17 14q5 1 5 7'],
};
export default function NavigationIcon({name}:{name:keyof typeof icons}){
 const [shape,detail]=icons[name];
 return <svg className="pos-icon navigation-icon" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true">
  <path d={shape} fill="currentColor" fillOpacity=".15"/>
  <path d={detail}/>
 </svg>;
}
