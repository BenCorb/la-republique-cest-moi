/* @ds-bundle: {"format":4,"namespace":"RCM","components":[]} */
/* Icônes : Lucide (ISC), extraites de @lucide/svelte 1.79.0. */
(function () {
  var ICONS = {"hourglass":[["path",{"d":"M5 22h14"}],["path",{"d":"M5 2h14"}],["path",{"d":"M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"}],["path",{"d":"M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"}]],"megaphone":[["path",{"d":"M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"}],["path",{"d":"M6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14"}],["path",{"d":"M8 6v8"}]],"piggy-bank":[["path",{"d":"M11 17h3v2a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3a3.16 3.16 0 0 0 2-2h1a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1h-1a5 5 0 0 0-2-4V3a4 4 0 0 0-3.2 1.6l-.3.4H11a6 6 0 0 0-6 6v1a5 5 0 0 0 2 4v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1z"}],["path",{"d":"M16 10h.01"}],["path",{"d":"M2 8v1a2 2 0 0 0 2 2h1"}]],"wallet":[["path",{"d":"M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"}],["path",{"d":"M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"}]],"thumbs-up":[["path",{"d":"M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"}],["path",{"d":"M7 10v12"}]],"heart-pulse":[["path",{"d":"M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"}],["path",{"d":"M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"}]],"zap":[["path",{"d":"M15.914 4a1.5 1.5 0 00-2.474-1.561l-9 9A1.5 1.5 0 005.5 14h4.002a.5.5 0 01.471.666L8.086 20a1.5 1.5 0 002.475 1.56l9-9A1.5 1.5 0 0018.5 10h-3.997a.5.5 0 01-.472-.667z"}]],"eye":[["path",{"d":"M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"}],["circle",{"cx":"12","cy":"12","r":"3"}]],"gavel":[["path",{"d":"m14 13-8.381 8.38a1 1 0 0 1-3.001-3l8.384-8.381"}],["path",{"d":"m16 16 6-6"}],["path",{"d":"m21.5 10.5-8-8"}],["path",{"d":"m8 8 6-6"}],["path",{"d":"m8.5 7.5 8 8"}]],"shield":[["path",{"d":"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"}]],"clipboard-check":[["rect",{"width":"8","height":"4","x":"8","y":"2","rx":"1","ry":"1"}],["path",{"d":"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"}],["path",{"d":"m9 14 2 2 4-4"}]],"hard-hat":[["path",{"d":"M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5"}],["path",{"d":"M14 6a6 6 0 0 1 6 6v3"}],["path",{"d":"M4 15v-3a6 6 0 0 1 6-6"}],["rect",{"x":"2","y":"15","width":"20","height":"4","rx":"1"}]],"house":[["path",{"d":"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"}],["path",{"d":"M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"}]],"gem":[["path",{"d":"M10.5 3 8 9l4 13 4-13-2.5-6"}],["path",{"d":"M17 3a2 2 0 0 1 1.6.8l3 4a2 2 0 0 1 .013 2.382l-7.99 10.986a2 2 0 0 1-3.247 0l-7.99-10.986A2 2 0 0 1 2.4 7.8l2.998-3.997A2 2 0 0 1 7 3z"}],["path",{"d":"M2 9h20"}]],"flag":[["path",{"d":"M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"}]],"building":[["path",{"d":"M12 10h.01"}],["path",{"d":"M12 14h.01"}],["path",{"d":"M12 6h.01"}],["path",{"d":"M16 10h.01"}],["path",{"d":"M16 14h.01"}],["path",{"d":"M16 6h.01"}],["path",{"d":"M8 10h.01"}],["path",{"d":"M8 14h.01"}],["path",{"d":"M8 6h.01"}],["path",{"d":"M9 22v-3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"}],["rect",{"x":"4","y":"2","width":"16","height":"20","rx":"2"}]],"briefcase-business":[["path",{"d":"M12 12h.01"}],["path",{"d":"M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"}],["path",{"d":"M22 13a18.15 18.15 0 0 1-20 0"}],["rect",{"width":"20","height":"14","x":"2","y":"6","rx":"2"}]],"footprints":[["path",{"d":"M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"}],["path",{"d":"M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"}],["path",{"d":"M16 17h4"}],["path",{"d":"M4 13h4"}]],"newspaper":[["path",{"d":"M15 18h-5"}],["path",{"d":"M18 14h-8"}],["path",{"d":"M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-4 0v-9a2 2 0 0 1 2-2h2"}],["rect",{"width":"8","height":"4","x":"10","y":"6","rx":"1"}]],"coins":[["path",{"d":"M13.744 17.736a6 6 0 1 1-7.48-7.48"}],["path",{"d":"M15 6h1v4"}],["path",{"d":"m6.134 14.768.866-.5 2 3.464"}],["circle",{"cx":"16","cy":"8","r":"6"}]],"coffee":[["path",{"d":"M10 2v2"}],["path",{"d":"M14 2v2"}],["path",{"d":"M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"}],["path",{"d":"M6 2v2"}]],"landmark":[["path",{"d":"M10 18v-7"}],["path",{"d":"M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949z"}],["path",{"d":"M14 18v-7"}],["path",{"d":"M18 18v-7"}],["path",{"d":"M3 22h18"}],["path",{"d":"M6 18v-7"}]],"users":[["path",{"d":"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"}],["path",{"d":"M16 3.128a4 4 0 0 1 0 7.744"}],["path",{"d":"M22 21v-2a4 4 0 0 0-3-3.87"}],["circle",{"cx":"9","cy":"7","r":"4"}]],"vote":[["path",{"d":"m9 12 2 2 4-4"}],["path",{"d":"M5 7c0-1.1.9-2 2-2h10a2 2 0 0 1 2 2v12H5V7Z"}],["path",{"d":"M22 19H2"}]],"handshake":[["path",{"d":"m11 17 2 2a1 1 0 1 0 3-3"}],["path",{"d":"m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"}],["path",{"d":"m21 3 1 11h-2"}],["path",{"d":"M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"}],["path",{"d":"M3 4h8"}]],"scale":[["path",{"d":"M12 3v18"}],["path",{"d":"m19 8 3 8a5 5 0 0 1-6 0zV7"}],["path",{"d":"M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1"}],["path",{"d":"m5 8 3 8a5 5 0 0 1-6 0zV7"}],["path",{"d":"M7 21h10"}]],"plus":[["path",{"d":"M5 12h14"}],["path",{"d":"M12 5v14"}]],"x":[["path",{"d":"M18 6 6 18"}],["path",{"d":"m6 6 12 12"}]],"chevron-right":[["path",{"d":"m9 18 6-6-6-6"}]],"chevron-down":[["path",{"d":"m6 9 6 6 6-6"}]],"arrow-up":[["path",{"d":"m5 12 7-7 7 7"}],["path",{"d":"M12 19V5"}]],"arrow-down":[["path",{"d":"M12 5v14"}],["path",{"d":"m19 12-7 7-7-7"}]],"dices":[["rect",{"width":"12","height":"12","x":"2","y":"10","rx":"2","ry":"2"}],["path",{"d":"m17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6"}],["path",{"d":"M6 18h.01"}],["path",{"d":"M10 14h.01"}],["path",{"d":"M15 6h.01"}],["path",{"d":"M18 9h.01"}]],"refresh-cw":[["path",{"d":"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"}],["path",{"d":"M21 3v5h-5"}],["path",{"d":"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"}],["path",{"d":"M8 16H3v5"}]],"clock":[["circle",{"cx":"12","cy":"12","r":"10"}],["path",{"d":"M12 6v6l4 2"}]],"map-pin":[["path",{"d":"M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"}],["circle",{"cx":"12","cy":"10","r":"3"}]],"archive":[["rect",{"width":"20","height":"5","x":"2","y":"3","rx":"1"}],["path",{"d":"M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"}],["path",{"d":"M10 12h4"}]],"mic":[["path",{"d":"M12 19v3"}],["path",{"d":"M19 10v2a7 7 0 0 1-14 0v-2"}],["rect",{"x":"9","y":"2","width":"6","height":"13","rx":"3"}]],"calendar-days":[["path",{"d":"M8 2v3"}],["path",{"d":"M16 2v3"}],["rect",{"x":"3","y":"3","width":"18","height":"18","rx":"2"}],["path",{"d":"M3 9h18"}],["path",{"d":"M8 13h.01"}],["path",{"d":"M12 13h.01"}],["path",{"d":"M16 13h.01"}],["path",{"d":"M8 17h.01"}],["path",{"d":"M12 17h.01"}],["path",{"d":"M16 17h.01"}]],"pen-line":[["path",{"d":"M13 21h8"}],["path",{"d":"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"}]],"pin":[["path",{"d":"M12 17v5"}],["path",{"d":"M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"}]],"grip-vertical":[["circle",{"cx":"9","cy":"12","r":"1"}],["circle",{"cx":"9","cy":"5","r":"1"}],["circle",{"cx":"9","cy":"19","r":"1"}],["circle",{"cx":"15","cy":"12","r":"1"}],["circle",{"cx":"15","cy":"5","r":"1"}],["circle",{"cx":"15","cy":"19","r":"1"}]],"log-out":[["path",{"d":"m16 17 5-5-5-5"}],["path",{"d":"M21 12H9"}],["path",{"d":"M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"}]],"download":[["path",{"d":"M12 15V3"}],["path",{"d":"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"}],["path",{"d":"m7 10 5 5 5-5"}]],"play":[["path",{"d":"M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"}]],"book-open":[["path",{"d":"M12 5v16"}],["path",{"d":"M20.001 19A2 2 0 0022 17V5a2 2 0 00-1.999-2L16 3.002A5 5 0 0012 5a5 5 0 00-4-2H4a2 2 0 00-2 2v12a2 2 0 001.999 2H8a5 5 0 014 2 5 5 0 014-2z"}]],"stamp":[["path",{"d":"M14 13V8.5C14 7 15 7 15 5a3 3 0 0 0-6 0c0 2 1 2 1 3.5V13"}],["path",{"d":"M20 15.5a2.5 2.5 0 0 0-2.5-2.5h-11A2.5 2.5 0 0 0 4 15.5V17a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1z"}],["path",{"d":"M5 22h14"}]],"file-text":[["path",{"d":"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"}],["path",{"d":"M14 2v5a1 1 0 0 0 1 1h5"}],["path",{"d":"M10 9H8"}],["path",{"d":"M16 13H8"}],["path",{"d":"M16 17H8"}]],"info":[["circle",{"cx":"12","cy":"12","r":"10"}],["path",{"d":"M12 16v-4"}],["path",{"d":"M12 8h.01"}]],"check":[["path",{"d":"M20 6 9 17l-5-5"}]],"lock":[["rect",{"width":"18","height":"11","x":"3","y":"11","rx":"2","ry":"2"}],["path",{"d":"M7 11V7a5 5 0 0 1 10 0v4"}]],"compass":[["circle",{"cx":"12","cy":"12","r":"10"}],["path",{"d":"m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"}]],"trending-up":[["path",{"d":"M16 7h6v6"}],["path",{"d":"m22 7-8.5 8.5-5-5L2 17"}]],"list-checks":[["path",{"d":"M13 5h8"}],["path",{"d":"M13 12h8"}],["path",{"d":"M13 19h8"}],["path",{"d":"m3 17 2 2 4-4"}],["path",{"d":"m3 7 2 2 4-4"}]],"square-pen":[["path",{"d":"M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"}],["path",{"d":"M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"}]],"calendar":[["path",{"d":"M8 2v3"}],["path",{"d":"M16 2v3"}],["rect",{"x":"3","y":"3","width":"18","height":"18","rx":"2"}],["path",{"d":"M3 9h18"}]],"mail":[["path",{"d":"m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"}],["rect",{"x":"2","y":"4","width":"20","height":"16","rx":"2"}]],"user-round":[["circle",{"cx":"12","cy":"8","r":"5"}],["path",{"d":"M20 21a8 8 0 0 0-16 0"}]],"baby":[["path",{"d":"M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5"}],["path",{"d":"M15 12h.01"}],["path",{"d":"M19.38 6.813A9 9 0 0 1 20.8 10.2a2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1"}],["path",{"d":"M9 12h.01"}]],"briefcase":[["path",{"d":"M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"}],["rect",{"width":"20","height":"14","x":"2","y":"6","rx":"2"}]],"graduation-cap":[["path",{"d":"M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"}],["path",{"d":"M22 10v6"}],["path",{"d":"M6 12.5V16a6 3 0 0 0 12 0v-3.5"}]],"tractor":[["path",{"d":"m10 11 11 .9a1 1 0 0 1 .8 1.1l-.665 4.158a1 1 0 0 1-.988.842H20"}],["path",{"d":"M16 18h-5"}],["path",{"d":"M18 5a1 1 0 0 0-1 1v5.573"}],["path",{"d":"M3 4h8.129a1 1 0 0 1 .99.863L13 11.246"}],["path",{"d":"M4 11V4"}],["path",{"d":"M7 15h.01"}],["path",{"d":"M8 10.1V4"}],["circle",{"cx":"18","cy":"18","r":"2"}],["circle",{"cx":"7","cy":"15","r":"5"}]],"door-open":[["path",{"d":"M10 21H2"}],["path",{"d":"M10 3H7a2 2 0 00-2 2v16"}],["path",{"d":"M14 12h.01"}],["path",{"d":"M19 21V5a2 2 0 00-1.675-1.974l-6.163-1.013A1 1 0 0010 3v18a1 1 0 001.124.992z"}],["path",{"d":"M22 21h-3"}]],"store":[["path",{"d":"M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5"}],["path",{"d":"M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244"}],["path",{"d":"M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05"}]],"sparkles":[["path",{"d":"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"}],["path",{"d":"M20 2v4"}],["path",{"d":"M22 4h-4"}],["circle",{"cx":"4","cy":"20","r":"2"}]],"chevron-left":[["path",{"d":"m15 18-6-6 6-6"}]],"hand-coins":[["path",{"d":"M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17"}],["path",{"d":"m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9"}],["path",{"d":"m2 16 6 6"}],["circle",{"cx":"16","cy":"9","r":"2.9"}],["circle",{"cx":"6","cy":"5","r":"3"}]],"scroll-text":[["path",{"d":"M15 12h-5"}],["path",{"d":"M15 8h-5"}],["path",{"d":"M19 17V5a2 2 0 0 0-2-2H4"}],["path",{"d":"M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3"}]],"message-square":[["path",{"d":"M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z"}]],"award":[["path",{"d":"m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526"}],["circle",{"cx":"12","cy":"8","r":"6"}]],"triangle-alert":[["path",{"d":"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"}],["path",{"d":"M12 9v4"}],["path",{"d":"M12 17h.01"}]],"trash-2":[["path",{"d":"M10 11v6"}],["path",{"d":"M14 11v6"}],["path",{"d":"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"}],["path",{"d":"M3 6h18"}],["path",{"d":"M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"}]],"circle-alert":[["circle",{"cx":"12","cy":"12","r":"10"}],["line",{"x1":"12","x2":"12","y1":"8","y2":"12"}],["line",{"x1":"12","x2":"12.01","y1":"16","y2":"16"}]],"paperclip":[["path",{"d":"m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551"}]],"trophy":[["path",{"d":"M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2"}],["path",{"d":"M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2"}],["path",{"d":"M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3"}],["path",{"d":"M4 22h16"}],["path",{"d":"M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"}],["path",{"d":"M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3"}]],"rotate-ccw":[["path",{"d":"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"}],["path",{"d":"M3 3v5h5"}]],"sticky-note":[["path",{"d":"M21 9a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z"}],["path",{"d":"M15 3v5a1 1 0 0 0 1 1h5"}]],"receipt":[["path",{"d":"M12 17V7"}],["path",{"d":"M16 8h-6a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H8"}],["path",{"d":"M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z"}]],"flame":[["path",{"d":"M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"}]],"sparkle":[["path",{"d":"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"}]],"lightbulb":[["path",{"d":"M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"}],["path",{"d":"M9 18h6"}],["path",{"d":"M10 22h4"}]],"bike":[["circle",{"cx":"18.5","cy":"17.5","r":"3.5"}],["circle",{"cx":"5.5","cy":"17.5","r":"3.5"}],["circle",{"cx":"15","cy":"5","r":"1"}],["path",{"d":"M12 17.5V14l-3-3 4-3 2 3h2"}]]};
  var RES = {
    influence: { icon: 'megaphone', color: 'var(--res-influence)', label: 'Influence' },
    budget: { icon: 'piggy-bank', color: 'var(--res-budget)', label: 'Budget politique' },
    cash: { icon: 'wallet', color: 'var(--res-cash)', label: 'Argent personnel' },
    time: { icon: 'hourglass', color: 'var(--res-time)', label: 'Temps' },
    popularity: { icon: 'thumbs-up', color: 'var(--res-popularity)', label: 'Popularité' },
    health: { icon: 'heart-pulse', color: 'var(--res-health)', label: 'Santé' },
    stress: { icon: 'zap', color: 'var(--res-stress)', label: 'Stress' },
    exposure: { icon: 'eye', color: 'var(--res-exposure)', label: 'Exposition médiatique' },
    justice: { icon: 'gavel', color: 'var(--res-justice)', label: 'Risque judiciaire' },
    defense: { icon: 'shield', color: 'var(--res-defense)', label: 'Défense' },
    preparation: { icon: 'clipboard-check', color: 'var(--res-preparation)', label: 'Préparation de campagne' },
    popular: { icon: 'hard-hat', color: 'var(--res-electoral)', label: 'Classes populaires' },
    middle: { icon: 'house', color: 'var(--res-electoral)', label: 'Classes moyennes' },
    wealthy: { icon: 'gem', color: 'var(--res-electoral)', label: 'Électeurs aisés' },
    activists: { icon: 'flag', color: 'var(--res-influence)', label: 'Militants' },
    apparatus: { icon: 'building', color: 'var(--res-influence)', label: 'Appareil du parti' },
    business: { icon: 'briefcase-business', color: 'var(--res-influence)', label: 'Milieux d\u2019affaires' }
  };
  var THEMES = {
    field: { icon: 'footprints', color: 'var(--cat-field)', label: 'Terrain' },
    party: { icon: 'vote', color: 'var(--cat-party)', label: 'Parti' },
    media: { icon: 'newspaper', color: 'var(--cat-media)', label: 'Médias' },
    institution: { icon: 'landmark', color: 'var(--cat-institution)', label: 'Mandat' },
    money: { icon: 'coins', color: 'var(--cat-money)', label: 'Réseau et argent' },
    personal: { icon: 'coffee', color: 'var(--cat-personal)', label: 'Vie perso' },
    team: { icon: 'users', color: 'var(--cat-justice)', label: 'Équipe' }
  };
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;'); }
  /** Icône Lucide en SVG (chaîne). Taille en px, épaisseur de trait 2 par défaut. */
  function icon(name, opts) {
    opts = opts || {};
    var node = ICONS[name];
    if (!node) return '';
    var size = opts.size || 24, sw = opts.stroke || 2;
    var body = node.map(function (n) {
      var attrs = Object.keys(n[1]).filter(function (k) { return k !== 'key'; })
        .map(function (k) { return k + '="' + esc(n[1][k]) + '"'; }).join(' ');
      return '<' + n[0] + ' ' + attrs + '/>';
    }).join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + sw +
      '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
  }
  /** Remplit chaque [data-icon] (ou [data-res] / [data-theme-icon]) de son SVG. */
  function hydrate(root) {
    root = root || document;
    root.querySelectorAll('[data-icon],[data-res],[data-theme-icon]').forEach(function (el) {
      var name = el.getAttribute('data-icon');
      var size = +(el.getAttribute('data-size') || 0) || undefined;
      var sw = +(el.getAttribute('data-stroke') || 0) || undefined;
      var res = el.getAttribute('data-res');
      var th = el.getAttribute('data-theme-icon');
      if (res && RES[res]) { name = name || RES[res].icon; el.style.color = el.style.color || RES[res].color; if (!el.hasAttribute('title') && !el.closest('[title]')) el.setAttribute('title', RES[res].label); }
      if (th && THEMES[th]) { name = name || THEMES[th].icon; }
      el.innerHTML = icon(name, { size: size, stroke: sw });
    });
    return root;
  }
  function reduced() { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  /** Bulle de variation qui monte puis se fixe (Game Dev Tycoon) : sens = gain | cost | risk. */
  function flash(el, text, sense) {
    var b = document.createElement('span');
    b.className = 'rc-flash rc-flash--' + (sense || 'gain');
    b.textContent = text;
    el.appendChild(b);
    if (reduced()) { b.classList.add('rc-flash--still'); return b; }
    setTimeout(function () { b.classList.add('rc-flash--settled'); }, 900);
    return b;
  }
  /** Pose un tampon (rotation et léger rebond, une fois). */
  function stamp(el) { el.classList.remove('rc-stamp--land'); void el.offsetWidth; el.classList.add('rc-stamp--land'); return el; }
  /** Fait glisser une jauge vers sa nouvelle valeur (0–100). */
  function slide(el, value) { el.style.setProperty('--v', String(Math.max(0, Math.min(100, value)))); return el; }
  function txt(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function themeColor(t) { return THEMES[t] ? THEMES[t].color : (t || 'var(--cat-other)'); }
  var ARROW = { gain: 'arrow-up', cost: 'arrow-down', risk: 'arrow-up' };
  var SENSE = { gain: 'gain', cost: 'coût', risk: 'risque' };
  /** Pastille d'effet : { res, value, sense: gain|cost|risk|neutral, die } */
  function chip(c) {
    var r = RES[c.res] || {};
    return '<span class="rc-chip' + (c.sense && c.sense !== 'neutral' ? ' rc-chip--' + c.sense : '') + '" title="' + esc((r.label || '') + ' ' + c.value) + '">' +
      (r.icon ? '<span class="rc-ico" style="color:' + r.color + '">' + icon(r.icon) + '</span>' : '') +
      '<span>' + txt(c.value) + '</span>' +
      (c.die ? '<span class="rc-ico rc-chip__die" title="Fourchette">' + icon('dices') + '</span>' : '') +
      '<span class="rc-sr">' + txt((r.label || '') + ' ' + c.value + (c.sense ? ' (' + (SENSE[c.sense] || '') + ')' : '') + (c.die ? ', variable' : '')) + '</span></span>';
  }
  /** Effet compact de carte : { res, sense, dir } → icône + flèche. La flèche suit la direction (dir : up | down), la couleur suit le sens ; sans dir, gain monte et coût descend. */
  function eff(e) {
    var r = RES[e.res] || {};
    return '<span class="rc-eff rc-eff--' + e.sense + '" title="' + esc(r.label + ' : ' + (SENSE[e.sense] || '')) + '">' +
      '<span class="rc-ico" style="color:' + r.color + '">' + icon(r.icon) + '</span>' +
      '<span class="rc-ico rc-eff__arrow">' + icon(e.dir ? (e.dir === 'down' ? 'arrow-down' : 'arrow-up') : (ARROW[e.sense] || 'arrow-up'), { stroke: 2.5 }) + '</span>' +
      '<span class="rc-sr">' + txt(r.label + ' ' + (SENSE[e.sense] || '')) + '</span></span>';
  }
  /** Ressource touchée, sans sens ni montant. */
  function touch(res) {
    var r = RES[res] || {};
    return '<span class="rc-touch" title="Touche : ' + esc(r.label) + '"><span class="rc-ico" style="color:' + r.color + '">' + icon(r.icon) + '</span><span class="rc-sr">Touche ' + txt(r.label) + '</span></span>';
  }
  /**
   * Carte grande (gabarit unique). o = { theme, icon, time, price, title, kicker, effects:[{res,sense}],
   * drawn, planned, locked, formats (n) | choose (bool), mark (texte), medal: {initials} }
   */
  function card(o) {
    var cls = 'rc-card' + (o.selected ? ' rc-card--selected' : '') + (o.drawn ? ' rc-card--drawn' : '') + (o.planned ? ' rc-card--planned' : '') + (o.locked ? ' rc-card--locked' : '') + (o.medal ? ' rc-card--person' : '');
    var band = o.medal
      ? '<span class="rc-medal rc-medal--lg" style="--theme:' + themeColor(o.theme) + '">' + txt(o.medal) + '</span>'
      : '<span class="rc-ico">' + icon(o.icon || (THEMES[o.theme] || {}).icon || 'file-text', { stroke: 1.6 }) + '</span>';
    var mark = o.mark || (o.drawn ? 'Ce trimestre' : '');
    var play = o.formats ? '<button type="button" class="rc-formats">' + o.formats + ' formats<span class="rc-ico">' + icon('chevron-right') + '</span></button>'
      : o.choose ? '<button type="button" class="rc-formats">' + txt(o.choose === true ? 'Choisir' : o.choose) + '<span class="rc-ico">' + icon('chevron-right') + '</span></button>'
      : o.noplay ? '' : '<button type="button" class="rc-play" aria-label="Ajouter « ' + esc(o.title) + ' » au plan"' + (o.locked ? ' disabled' : '') + '><span class="rc-ico">' + icon(o.playIcon || 'plus', { stroke: 2.5 }) + '</span></button>';
    return '<article class="' + cls + '" style="--theme:' + themeColor(o.theme) + '" tabindex="0" aria-label="' + esc(o.title) + '"' + (o.selectable ? ' role="button" aria-pressed="' + (o.selected ? 'true' : 'false') + '"' : '') + '>' +
      '<div class="rc-card__band">' + band +
      (o.time != null ? '<span class="rc-time rc-card__time" title="' + o.time + ' points de temps"><span class="rc-ico">' + icon('hourglass', { stroke: 2.25 }) + '</span><b>' + o.time + '</b><span class="rc-sr">points de temps</span></span>' : '') +
      (o.price ? '<span class="rc-price rc-card__price"><span class="rc-ico" style="color:' + (RES[o.priceRes || 'budget'].color) + '">' + icon(RES[o.priceRes || 'budget'].icon) + '</span>' + txt(o.price) + '</span>' : '') +
      (o.selected ? '<span class="rc-card__check"><span class="rc-ico">' + icon('check', { stroke: 3 }) + '</span></span>' : '') +
      (o.planned ? '<span class="rc-card__count" aria-label="Au plan ×' + o.planned + '">×' + o.planned + '</span>' : '') +
      (mark ? '<span class="rc-card__mark"><span class="rc-ico">' + icon(o.drawn ? 'refresh-cw' : (o.markIcon || 'clock')) + '</span>' + txt(mark) + '</span>' : '') +
      '</div><div class="rc-card__body"><div>' +
      (o.kicker ? '<div class="rc-card__kicker">' + txt(o.kicker) + '</div>' : '') +
      '<div class="rc-card__title" lang="fr">' + txt(o.title) + '</div></div>' +
      '<div class="rc-card__foot"><span class="rc-card__effects">' + (o.effects || []).map(eff).join('') + '</span>' + play + '</div></div></article>';
  }
  /** Mini-carte du carnet. o = { theme, icon, time, title, pinned, drawn, reserved, tools } */
  function mini(o) {
    var cls = 'rc-mini' + (o.pinned ? ' rc-mini--pinned' : '') + (o.drawn ? ' rc-mini--drawn' : '') + (o.reserved ? ' rc-mini--reserved' : '');
    return '<div class="' + cls + '" style="--theme:' + themeColor(o.theme) + '" tabindex="0" aria-label="' + esc(o.title + ', ' + o.time + ' points de temps' + (o.pinned ? ', épinglée' : '')) + '">' +
      '<div class="rc-mini__band"><span class="rc-ico">' + icon(o.icon || (THEMES[o.theme] || {}).icon || 'file-text', { stroke: 1.8 }) + '</span>' +
      '<span class="rc-mini__time"><span class="rc-ico">' + icon('hourglass', { stroke: 2.5 }) + '</span>' + o.time + '</span></div>' +
      '<div class="rc-mini__title" lang="fr">' + txt(o.title) + '</div>' +
      (o.tools ? '<div class="rc-mini__tools"><button type="button" class="rc-mini__tool" aria-label="' + (o.pinned ? 'Désépingler' : 'Épingler pour répéter') + '"><span class="rc-ico">' + icon('pin') + '</span></button><button type="button" class="rc-mini__tool" aria-label="Retirer"><span class="rc-ico">' + icon('x') + '</span></button></div>'
        : (o.pinned ? '<span class="rc-ico rc-mini__pin" title="Épinglée : se répète">' + icon('pin') + '</span>' : '')) +
      '</div>';
  }
  /** Carte de choix (décision). o = { key, title, hint, touches:[res] } : le raccourci clavier tient lieu de repère, pas de lettre. */
  function choice(o) {
    return '<button type="button" class="rc-choice"' + (o.key ? ' aria-keyshortcuts="' + esc(o.key) + '"' : '') + '>' +
      (o.key ? '<span class="rc-choice__key" title="Touche ' + esc(o.key) + '">' + txt(o.key) + '</span>' : '') +
      '<span class="rc-choice__body"><span class="rc-choice__title">' + txt(o.title) + '</span>' +
      (o.hint ? '<span class="rc-choice__hint">' + txt(o.hint) + '</span>' : '') + '</span>' +
      '<span class="rc-choice__touch" aria-label="Ressources touchées">' + (o.touches || []).map(touch).join('') + '</span></button>';
  }
  var api = { icon: icon, hydrate: hydrate, flash: flash, stamp: stamp, slide: slide, card: card, mini: mini, choice: choice, chip: chip, eff: eff, touch: touch, RES: RES, THEMES: THEMES, icons: Object.keys(ICONS) };
  window.RCM = Object.assign(window.RCM || {}, api);
})();
