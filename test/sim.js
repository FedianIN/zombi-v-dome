const Z=require('../js/engine.js');
let stats={over:0,players:0,monsters:0,stuck:0,turns:[],err:0};
for(let g=0;g<400;g++){
  const n=2+g%4, ids=Z.CHAR_IDS.slice(0,n);
  const S=Z.newGame(ids.map((c,i)=>({name:'B'+i,type:'bot',char:c})));
  let steps=0;
  while(S.phase!=='over'&&steps<6000){
    const a=Z.botAct(S); if(!a){stats.err++;console.log('noact',S.phase);break;}
    const r=Z.applyAction(S,S.actor,a);
    if(!r.ok){stats.err++; if(stats.err<5)console.log('ERR',r.err,JSON.stringify(a),S.phase,S.actor); break;}
    steps++;
  }
  if(S.phase==='over'){stats.over++;stats[S.winner]++;stats.turns.push(steps)}else stats.stuck++;
}
stats.avg=stats.turns.reduce((a,b)=>a+b,0)/stats.turns.length; delete stats.turns;
console.log(stats);
