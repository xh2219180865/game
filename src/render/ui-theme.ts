/** Presentation pigments only. Faction identity and simulation values live outside the UI theme. */
export const UI={
  text:{title:'#FFF2D2',body:'#F6E6C6',muted:'#D6BFA0',gold:'#F7CE7C'},
  paper:{light:'#F9E9C4',edge:'#E5C794',ink:'#382114',note:'#5D3A22',seal:'#711E15'},
  panel:{wood:'#1D100B',edge:'#9B7647',light:'#462B1C',deep:'#1F140E',recess:'#120A07B8'},
  primary:{top:'#FFECA6',mid:'#E6AE4C',bottom:'#9E5F20',rim:'#FFE291',text:'#2E1608',base:'#52280E',glint:'#FFF9DB'},
  secondary:{top:'#412E21',bottom:'#1F1611',rim:'#A78352',text:'#F7E6C6'},
  selected:{top:'#6D3E21',bottom:'#381D10',rim:'#F0BF62',text:'#FFEAB2'},
  quiet:{top:'#2E221A',bottom:'#1A130F',rim:'#8B6F4B',text:'#EADAC0'},
  danger:{top:'#5E2320',bottom:'#311212',rim:'#C86452',text:'#FFC0AE'},
  orders:{
    offensive:{thread:'#FF9A5C',glow:'#F7642899',cloth:'#96301D',base:'#451B14'},
    support:{thread:'#93D2F5',glow:'#59A4DF94',cloth:'#224B6B',base:'#152B3E'},
    tactical:{thread:'#7DE5BC',glow:'#3AC7958C',cloth:'#175746',base:'#11342D'},
    passive:{thread:'#F5D38E',glow:'#FFDC9296',cloth:'#85301C',base:'#542F18'},
  },
  field:{sun:{
    'terrain-plains':'#F9D86A2A','terrain-desert':'#FFC8662E','terrain-snow':'#FFEFCC1A',
    'terrain-marsh':'#C7E8DF22','terrain-autumn':'#F2B45C2E','terrain-night':'#8AA8D61C',
  },shadow:'#1C1209B0'},
} as const;
export type ButtonStyle='primary'|'secondary'|'selected'|'quiet'|'danger';
