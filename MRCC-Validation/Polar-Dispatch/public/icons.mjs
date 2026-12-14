const shapes={
 dashboard:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 layers:'<path d="m3 7 9-5 9 5-9 5zM3 12l9 5 9-5M3 17l9 5 9-5"/>',
 inbox:'<path d="m3 14 3-9h12l3 9v5H3zM3 14h5l2 3h4l2-3h5"/>',
 upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/>',
 cases:'<rect x="3" y="6" width="18" height="15" rx="2"/><path d="M8 6V3h8v3M3 12h18m-11 0v2h4v-2"/>',
 pulse:'<path d="M2 13h5l3-8 4 15 3-9 2 2h3"/>',
 hospital:'<path d="M5 21V4h14v17M2 21h20M9 21v-5h6v5M12 6v6m-3-3h6"/>',
 plane:'<path d="M22 2 14 22l-3-9-9-3 20-8ZM11 13l7-7"/>',
 map:'<path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15"/>',
 ship:'<path d="m2 14 10-3 10 3-4 6H6zM6 13V7h12v6m-9-6V4h6v3"/>',
 chevron:'<path d="m9 5 7 7-7 7"/>',down:'<path d="m6 9 6 6 6-6"/>', chevs:'<path d="m7 10 5-5 5 5m-10 4 5 5 5-5"/>',
 plus:'<path d="M12 4v16M4 12h16"/>',minus:'<path d="M4 12h16"/>',
 expand:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',locate:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
 cross:'<path d="M8 2h8v6h6v8h-6v6H8v-6H2V8h6z"/>',
 file:'<path d="M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h6"/>',
 x:'<path d="m5 5 14 14M19 5 5 19"/>', check:'<path d="m4 12 5 5L20 6"/>',
 search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1"/>',
 arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',route:'<circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M8 5h7a4 4 0 0 1 0 8H9a3 3 0 0 0 0 6h7"/>', info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-11v1"/>'
};
export const ic=(key,size=18)=>'<svg class="icon" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">'+shapes[key]+'</svg>';
