const Z=require('../js/engine.js');
function mk(seed){let a=seed;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
for(let g=0;g<30000;g++){
  Z.setRng(mk(g+1));
  const n=2+g%4, ids=Z.CHAR_IDS.slice(0,n);
  const S=Z.newGame(ids.map((c,i)=>({name:'B'+i,type:'bot',char:c})));
  let steps=0;
  while(S.phase!=='over'&&steps<6000){ const a=Z.botAct(S); const r=Z.applyAction(S,S.actor,a); if(!r.ok){console.log('ERR',r.err);break;} steps++; }
  if(S.phase!=='over'){
    console.log('STUCK seed',g+1,'players',n,'phase',S.phase,'actor',S.actor);
    console.log(S.seats.map(s=>[s.name,s.role,'hp'+s.hp,'pos'+s.pos,JSON.stringify(Object.fromEntries(Object.entries(s.inv).filter(e=>e[1])))].join(' ')).join('\n'));
    console.log('car',JSON.stringify(S.car),'mons',Z.openMonsters(S).map(i=>i+':'+S.cells[i].mon.type).join(' '));
    console.log('closed',S.cells.map((c,i)=>c.card?i+':'+c.card.kind+'/'+c.card.type:null).filter(Boolean).join(' '));
    console.log('loot',S.cells.map((c,i)=>c.loot?i+':'+JSON.stringify(c.loot):null).filter(Boolean).join(' '));
    console.log('boarded',Object.keys(S.edges).filter(k=>S.edges[k].boarded).join(' '));
    break;
  }
}
