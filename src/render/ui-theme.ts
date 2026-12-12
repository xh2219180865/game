/** Presentation pigments only. Faction identity and simulation values live outside the UI theme. */
export const UI={
  text:{title:'#FFF0CE',body:'#F8E7C9',muted:'#DDC8A7',gold:'#F6CE84'},
  paper:{light:'#F9E9C4',edge:'#E5C794',ink:'#382114',note:'#5D3A22',seal:'#711E15'},
  panel:{wood:'#28130E',edge:'#71402A',light:'#523321',deep:'#281C15',recess:'#170E0AAD'},
  primary:{top:'#FFE8A0',mid:'#EDBD62',bottom:'#C38A3F',rim:'#FFE4A0',text:'#361D0C',base:'#70421D',glint:'#FFF8D5'},
  secondary:{top:'#46362A',bottom:'#241D19',rim:'#957755',text:'#F7E4C3'},
  selected:{top:'#664329',bottom:'#382214',rim:'#D9AB60',text:'#FFE3A1'},
  quiet:{top:'#312922',bottom:'#201B17',rim:'#766450',text:'#E5D3B5'},
  danger:{top:'#512524',bottom:'#311718',rim:'#BA6050',text:'#FFBAA7'},
  orders:{
    offensive:{thread:'#FF9154',glow:'#F762278E',cloth:'#852F1D',base:'#421D17'},
    support:{thread:'#91CCF0',glow:'#579ED88A',cloth:'#244965',base:'#172D40'},
    tactical:{thread:'#77E2B6',glow:'#39C3917F',cloth:'#185344',base:'#133831'},
    passive:{thread:'#F4D18D',glow:'#FFDA8F90',cloth:'#802F1D',base:'#54311A'},
  },
  result:{
    win:{art:'drill-yard',veil:'#421F0D32',rim:'#FFDC7B',title:'#FFE39A',shadow:'#231208'},
    tie:{art:'war-table',veil:'#243634A8',rim:'#CFAF82',title:'#F2D9AF',shadow:'#142220'},
    loss:{art:'terrain-snow',veil:'#193449B3',rim:'#8BA2B4',title:'#D9E7EF',shadow:'#0C1928'},
  },
  field:{sun:{'terrain-plains':'#F9DC6E24','terrain-desert':'#FFCB6B26','terrain-snow':'#FFEFCC14'},shadow:'#23190F99'},
} as const;
export type ButtonStyle='primary'|'secondary'|'selected'|'quiet'|'danger';
export type ResultMood=keyof typeof UI.result;
