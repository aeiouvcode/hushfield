'use strict';
// Everything is synthesized in the listener's browser. No audio file or network source.
// Each place gets its own bed: tempo, register, timbre, texture and chord cycle.
const TAU = Math.PI * 2;
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));

const TIMBRES = {
  tine:  {h:[.49,.24,.105,.038], d:[1.28,2.10,4.60,8.50], felt:.016},  // soft struck tine
  bell:  {h:[.40,.20,.150,.085], d:[0.85,1.35,2.10,3.20], felt:.003},  // brighter, longer upper partials
  muted: {h:[.56,.13,.045,.010], d:[1.70,3.00,6.20,10.0], felt:.030}   // dark, felt-covered
};

function keyBuffer(ac, timbre) {
  const T = TIMBRES[timbre] || TIMBRES.tine;
  const sr=ac.sampleRate, length=Math.floor(sr*3.4), b=ac.createBuffer(1,length,sr), out=b.getChannelData(0);
  let seed=6347;
  for(let i=0;i<length;i++) {
    const t=i/sr, attack=1-Math.exp(-t*105), body=Math.exp(-t*T.d[0]);
    seed=(seed*1664525+1013904223)>>>0;
    const felt=((seed/4294967296)*2-1)*Math.exp(-t*125)*T.felt;
    out[i]=attack*(
      T.h[0]*Math.sin(TAU*261.6256*t)*body+
      T.h[1]*Math.sin(TAU*523.77*t+.12)*Math.exp(-t*T.d[1])+
      T.h[2]*Math.sin(TAU*789.2*t+.35)*Math.exp(-t*T.d[2])+
      T.h[3]*Math.sin(TAU*1064.5*t+.4)*Math.exp(-t*T.d[3])+felt);
  }
  return b;
}
function textureBuffer(ac, seed0) {
  const b=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate),d=b.getChannelData(0);
  let seed=seed0, brown=0;
  for(let i=0;i<d.length;i++){
    seed=(seed*1664525+1013904223)>>>0;
    brown=clamp(brown*.985+((seed/4294967296)*2-1)*.015,-.4,.4);
    d[i]=brown*.28;
  }
  return b;
}
const midi = n => 440*Math.pow(2,(n-69)/12);

const CH = {
  dm9:   {bass:38,notes:[62,65,69,72,76],lead:[81,79,76,72,74]},
  g13:   {bass:43,notes:[59,62,65,69,72],lead:[77,76,74,72,69]},
  cmaj9: {bass:36,notes:[60,64,67,71,74],lead:[76,74,71,67,69]},
  am9:   {bass:45,notes:[60,64,67,71,76],lead:[76,74,72,71,69]},
  fsm7:  {bass:30,notes:[54,57,61,64,68],lead:[73,71,68,64,66]},   // F#m7, darker
  em9:   {bass:28,notes:[52,55,59,62,66],lead:[71,69,66,62,64]},   // Em9, low
  bbmaj: {bass:34,notes:[58,62,65,69,72],lead:[77,74,72,69,65]},
  csm9:  {bass:37,notes:[61,64,68,71,75],lead:[80,78,75,71,73]}
};

// One bed per place. Different tempo, register, timbre, texture and cycle.
const PLACES = {
  field:  {bpm:72, gain:.43, lp:2600, timbre:'tine',  tex:'hiss',    texGain:.045, texLp:950,  brush:.008, oct:0,   prog:['dm9','g13','cmaj9','am9'], leadDensity:1, drone:0,   swellRate:.05},
  shore:  {bpm:56, gain:.38, lp:2000, timbre:'tine',  tex:'swell',   texGain:.085, texLp:700,  brush:.006, oct:-12, prog:['am9','fsm7','cmaj9','em9'], leadDensity:0, drone:45,  swellRate:.055},
  rain:   {bpm:84, gain:.32, lp:1700, timbre:'muted', tex:'hiss',    texGain:.115, texLp:1400, brush:.020, oct:0,   prog:['dm9','em9','cmaj9','am9'], leadDensity:0, drone:0,   swellRate:.09},
  snow:   {bpm:46, gain:.36, lp:3400, timbre:'bell',  tex:'hiss',    texGain:.018, texLp:2200, brush:0,    oct:12,  prog:['cmaj9','am9','fsm7','em9'], leadDensity:1, drone:0,   swellRate:.03},
  dunes:  {bpm:42, gain:.40, lp:1500, timbre:'tine',  tex:'swell',   texGain:.055, texLp:500,  brush:0,    oct:-12, prog:['em9','bbmaj','dm9','csm9'], leadDensity:0, drone:40, swellRate:.035},
  lake:   {bpm:38, gain:.34, lp:1200, timbre:'bell',  tex:'none',    texGain:0,    texLp:800,  brush:0,    oct:-12, prog:['em9','fsm7','am9','dm9'], leadDensity:0, drone:33,  swellRate:.02},
  wood:   {bpm:52, gain:.38, lp:900,  timbre:'muted', tex:'swell',   texGain:.035, texLp:600,  brush:.004, oct:-12, prog:['fsm7','em9','csm9','bbmaj'], leadDensity:0, drone:38, swellRate:.07},
  embers: {bpm:64, gain:.36, lp:1800, timbre:'tine',  tex:'crackle', texGain:.05,  texLp:1100, brush:.010, oct:0,   prog:['dm9','em9','am9','fsm7'], leadDensity:0, drone:0,   swellRate:.06}
};

export function createLofi(ac, output=ac.destination) {
  const master=ac.createGain();master.gain.value=0;
  const lowpass=ac.createBiquadFilter();lowpass.type='lowpass';lowpass.frequency.value=2600;lowpass.Q.value=.45;
  const comp=ac.createDynamicsCompressor();comp.threshold.value=-22;comp.knee.value=14;comp.ratio.value=2;comp.attack.value=.015;comp.release.value=.28;
  lowpass.connect(comp).connect(master).connect(ac.destination);
  const buffers={};for(const k of Object.keys(TIMBRES))buffers[k]=keyBuffer(ac,k);
  const grain=textureBuffer(ac,909);
  let scene='field', prof=PLACES.field, keys=buffers[prof.timbre];

  // texture chain, rebuilt when the place changes
  let texSrc=null,texGain=null,texFilter=null,swellLfo=null;
  function buildTexture(){
    if(texSrc){try{texSrc.stop();}catch(e){}texSrc.disconnect();texSrc=null;}
    if(swellLfo){try{swellLfo.stop();}catch(e){}swellLfo.disconnect();swellLfo=null;}
    if(texGain){texGain.disconnect();texGain=null;}
    if(texFilter){texFilter.disconnect();texFilter=null;}
    if(prof.tex==='none')return;
    texGain=ac.createGain();texGain.gain.value=prof.texGain;
    texFilter=ac.createBiquadFilter();
    texFilter.type=prof.tex==='swell'?'bandpass':'lowpass';
    texFilter.frequency.value=prof.texLp;
    texFilter.Q.value=prof.tex==='swell'?0.7:0.5;
    texSrc=ac.createBufferSource();texSrc.buffer=grain;texSrc.loop=true;
    texSrc.connect(texFilter).connect(texGain).connect(lowpass);texSrc.start();
    if(prof.tex==='swell'){
      swellLfo=ac.createOscillator();swellLfo.frequency.value=prof.swellRate||.05;
      const depth=ac.createGain();depth.gain.value=prof.texGain*.85;
      swellLfo.connect(depth).connect(texGain.gain);swellLfo.start();
    }
  }
  buildTexture();

  let timer=null,beat=0,next=ac.currentTime+.08,droneNode=null;
  function startDrone(){
    if(droneNode||!prof.drone)return;
    const o=ac.createOscillator(),g=ac.createGain();
    o.type='sine';o.frequency.value=midi(prof.drone);
    g.gain.setValueAtTime(0,ac.currentTime);g.gain.linearRampToValueAtTime(.055,ac.currentTime+1.5);
    o.connect(g).connect(lowpass);o.start();droneNode={o,g};
  }
  function stopDrone(){
    if(!droneNode)return;try{droneNode.o.stop();}catch(e){}droneNode.o.disconnect();droneNode=null;
  }
  function play(note,at,volume,duration=2.9){
    const src=ac.createBufferSource(),g=ac.createGain();src.buffer=keys;
    src.playbackRate.value=midi(note)/261.6256;
    g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(volume,at+.018);
    g.gain.setTargetAtTime(0,at+Math.min(duration*.55,1.1),Math.max(.14,duration*.28));
    src.connect(g).connect(lowpass);src.start(at);src.stop(at+Math.min(3.35, duration+1));
  }
  function brush(at,amount){
    const src=ac.createBufferSource(),bp=ac.createBiquadFilter(),g=ac.createGain();
    src.buffer=grain;bp.type='bandpass';bp.frequency.value=prof.tex==='hiss'?1150:900;bp.Q.value=.48;
    g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(amount,at+.012);
    g.gain.exponentialRampToValueAtTime(.0001,at+.095);
    src.connect(bp).connect(g).connect(lowpass);src.start(at);src.stop(at+.11);
  }
  function crackle(at,amount){
    const src=ac.createBufferSource(),hp=ac.createBiquadFilter(),g=ac.createGain();
    src.buffer=grain;hp.type='highpass';hp.frequency.value=1800+Math.random()*2200;
    g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(amount,at+.004);
    g.gain.exponentialRampToValueAtTime(.0001,at+.05);
    src.connect(hp).connect(g).connect(lowpass);src.start(at);src.stop(at+.06);
  }
  function schedule(n,at){
    const bar=Math.floor(n/8),pos=n%8,prog=prof.prog,c=CH[prog[bar%prog.length]],o=prof.oct;
    if(pos===0){play(c.bass+o,at,.19,2.5);for(let i=0;i<c.notes.length;i++)play(c.notes[i]+o,at+i*.018,.06,3);}
    if(pos===4){play(c.bass+12+o,at,.085,1.8);for(let i=1;i<4;i++)play(c.notes[i]+o,at+i*.022,.039,2.4);}
    if(prof.leadDensity&&[2,5,7].includes(pos)){
      const ix=(bar*3+pos)%c.lead.length;
      if((bar+pos)%5!==0)play(c.lead[ix]+o,at+(pos===5?.065:.018),.048,1.7);
    }
    if(prof.tex==='crackle'&&(pos===1||pos===3||pos===6))crackle(at+Math.random()*.2,prof.texGain*(.4+Math.random()*.7));
    if(prof.brush&&pos%2===1)brush(at+.045,prof.brush);
  }
  function tick(){
    if(ac.state!=='running')return;
    const sec=60/prof.bpm;
    while(next<ac.currentTime+.24){schedule(beat,next);beat++;next+=sec;}
  }
  return {
    start(){if(timer)return;next=ac.currentTime+.08;startDrone();tick();timer=setInterval(tick,100);},
    stop(){if(timer){clearInterval(timer);timer=null;}stopDrone();master.gain.setTargetAtTime(0,ac.currentTime,.15);},
    scene(name){
      const np=PLACES[name]?name:'field';
      if(np!==scene||!keys){
        scene=np;prof=PLACES[np];keys=buffers[prof.timbre];
        lowpass.frequency.setTargetAtTime(prof.lp,ac.currentTime,.7);
        buildTexture();
        if(timer){stopDrone();startDrone();}
      }
      if(timer)master.gain.setTargetAtTime(prof.gain,ac.currentTime,.55);
    },
    volume(on){master.gain.setTargetAtTime(on?prof.gain:0,ac.currentTime,on?.65:.18);},
    renderPreview(seconds=8){next=.08;beat=0;startDrone();const sec=60/prof.bpm;while(next<seconds){schedule(beat,next);beat++;next+=sec;}master.gain.value=prof.gain;},
    get active(){return !!timer;}
  };
}
