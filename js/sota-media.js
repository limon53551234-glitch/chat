// SOTA 4.4.1: interactive WebRTC, bounded playout requests and interval latency diagnostics.
(function(global){'use strict';
const DEFAULT_ICE=[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun.cloudflare.com:3478'}];
const AUDIO_CONSTRAINTS={echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:{ideal:1},sampleRate:{ideal:48000},latency:{ideal:0.02}};
const SCREEN_CONSTRAINTS={video:{frameRate:{ideal:10,max:12},width:{ideal:960,max:1280},height:{ideal:540,max:720}},audio:false};
const now=()=>global.performance?.now?.()??Date.now();
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const ms=v=>finite(v)?Math.round(v*100000)/100:null;
function audioDescription(d){
 // Codec packetization only. Certificates, fingerprints, ICE and transport security are untouched.
 if(!d?.sdp)return d;const sections=d.sdp.split(/(?=^m=)/m);
 const sdp=sections.map(section=>{if(!section.startsWith('m=audio '))return section;
  const lines=section.split('\r\n');while(lines.length&&!lines.at(-1))lines.pop();
  const opus=lines.map(x=>/^a=rtpmap:(\d+) opus\/48000/i.exec(x)).find(Boolean)?.[1];
  if(opus){const at=lines.findIndex(x=>x.startsWith('a=fmtp:'+opus+' '));const values=new Map();if(at>=0)for(const v of lines[at].slice(lines[at].indexOf(' ')+1).split(';')){const[k,...rest]=v.trim().split('=');if(k)values.set(k,rest.join('='));}
   for(const[k,v]of Object.entries({minptime:'10',useinbandfec:'1',stereo:'0','sprop-stereo':'0',maxaveragebitrate:'32000'}))values.set(k,v);
   const fmtp='a=fmtp:'+opus+' '+[...values].map(([k,v])=>k+'='+v).join(';');if(at>=0)lines[at]=fmtp;else lines.push(fmtp);
  }
  const kept=lines.filter(x=>!/^a=(?:max)?ptime:/.test(x));kept.push('a=ptime:20','a=maxptime:40');return kept.join('\r\n')+'\r\n';
 }).join('');return{type:d.type,sdp};
}
function receiverPolicy(receiver,kind){const result={};if(!receiver)return result;
 // jitterBufferTarget uses milliseconds; playoutDelayHint uses seconds. Both are requests, not guarantees.
 for(const[key,value]of [['jitterBufferTarget',kind==='audio'?40:60],['playoutDelayHint',kind==='audio'?0.04:0.06]]){
  if(!(key in receiver)){result[key]='unsupported';continue;}try{receiver[key]=value;result[key]=receiver[key];}catch(_){result[key]='rejected';}
 }return result;
}
class StatsWindow{
 constructor(){this.previous=new Map();}
 read(all,state,mainThreadLagMs=0){const report={state,sent:0,received:0,packets:0,level:0,relay:null,relayCandidateAvailable:false,rttMs:null,outgoingKbps:null,mainThreadLagMs:Math.round(mainThreadLagMs),audio:[],video:[],outbound:[]};let pair=null,pairId=null;const next=new Map();
  all.forEach(s=>{
   const kind=s.kind||s.mediaType;
   if(s.type==='outbound-rtp'){
    if(kind==='audio')report.sent+=s.bytesSent||0;const p=this.previous.get(s.id);const elapsed=p&&s.timestamp>p.timestamp?(s.timestamp-p.timestamp)/1000:null;
    const delta=k=>p&&finite(s[k])&&finite(p[k])&&s[k]>=p[k]?s[k]-p[k]:null;
    const frames=delta('framesEncoded'),packets=delta('packetsSent'),encoded=delta('totalEncodeTime'),queued=delta('totalPacketSendDelay');
    report.outbound.push({kind,bitrateKbps:elapsed&&delta('bytesSent')!==null?Math.round(delta('bytesSent')*8/elapsed/1000):null,encodeMs:frames>0&&encoded!==null?ms(encoded/frames):null,sendQueueMs:packets>0&&queued!==null?ms(queued/packets):null,framesPerSecond:s.framesPerSecond??null,qualityLimitationReason:s.qualityLimitationReason||null});next.set(s.id,{...s});
   }
   if(s.type==='inbound-rtp'){
    if(kind==='audio'){report.received+=s.bytesReceived||0;report.packets+=s.packetsReceived||0;report.level=s.audioLevel||0;}
    const p=this.previous.get(s.id),delta=k=>p&&finite(s[k])&&finite(p[k])&&s[k]>=p[k]?s[k]-p[k]:null;
    const emitted=delta('jitterBufferEmittedCount'),delay=delta('jitterBufferDelay'),target=delta('jitterBufferTargetDelay'),minimum=delta('jitterBufferMinimumDelay'),frames=delta('framesDecoded'),decoded=delta('totalDecodeTime');
    const item={kind,jitterMs:ms(s.jitter),bufferMs:emitted>0&&delay!==null?ms(delay/emitted):null,targetBufferMs:emitted>0&&target!==null?ms(target/emitted):null,minimumBufferMs:emitted>0&&minimum!==null?ms(minimum/emitted):null,decodeMs:frames>0&&decoded!==null?ms(decoded/frames):null,packetsLost:s.packetsLost??null,framesPerSecond:s.framesPerSecond??null,framesDropped:s.framesDropped??null,freezeCount:s.freezeCount??null,concealedSamples:s.concealedSamples??null};
    (kind==='audio'?report.audio:report.video).push(item);next.set(s.id,{...s});
   }
   if(s.type==='local-candidate'&&s.candidateType==='relay')report.relayCandidateAvailable=true;
   if(s.type==='transport'&&s.selectedCandidatePairId)pairId=s.selectedCandidatePairId;
   if(s.type==='candidate-pair'&&s.state==='succeeded'&&(s.selected||s.nominated))pair=s;
  });
  if(pairId)pair=all.get(pairId)||pair;
  if(pair){const local=all.get(pair.localCandidateId),remote=all.get(pair.remoteCandidateId);report.rttMs=ms(pair.currentRoundTripTime);report.outgoingKbps=finite(pair.availableOutgoingBitrate)?Math.round(pair.availableOutgoingBitrate/1000):null;report.protocol=local?.protocol||remote?.protocol||null;report.relayProtocol=local?.relayProtocol||null;if(local||remote)report.relay=local?.candidateType==='relay'||remote?.candidateType==='relay';}
  this.previous=next;return report;
 }
}
class MediaCall{
 constructor(o){this.o=o;this.closed=false;this.started=false;this.makingOffer=false;this.ignoreOffer=false;this.pendingIce=[];this.queue=Promise.resolve();this.audioStream=new MediaStream();this.videoStream=new MediaStream();this.statsWindow=new StatsWindow();this.history=[];this.policy={};this.screenTrack=null;
  this.pc=new RTCPeerConnection({iceServers:o.iceServers||DEFAULT_ICE,bundlePolicy:'max-bundle'});this.audio=this.pc.addTransceiver('audio',{direction:'sendrecv'});this.video=this.pc.addTransceiver('video',{direction:'sendrecv'});this.canOffer=!!o.initiator;this.applyReceivers();
  this.pc.onicecandidate=e=>{if(e.candidate&&!this.closed)this.send({kind:'ice',candidate:e.candidate.toJSON?e.candidate.toJSON():e.candidate});};
  this.pc.ontrack=e=>{this.applyReceivers();const stream=e.track.kind==='audio'?this.audioStream:this.videoStream;if(!stream.getTracks().some(t=>t.id===e.track.id))stream.addTrack(e.track);if(e.track.kind==='audio')o.onAudio?.(stream);else{if(!e.track.muted)o.onVideo?.(stream);e.track.onunmute=()=>{if(!this.closed)o.onVideo?.(stream);};e.track.onended=()=>o.onVideo?.(null);}};
  this.pc.onconnectionstatechange=()=>{if(this.closed)return;const s=this.pc.connectionState;if(s==='connected'){this.applyReceivers();this.tuneSenders();this.monitor();}o.onState?.(s);if(s==='failed'&&!this.restarted){this.restarted=true;this.pc.restartIce?.();if(this.canOffer)this.offer(true);}};
  this.pc.onnegotiationneeded=()=>{if(this.started&&this.canOffer)this.offer();};
 }
 applyReceivers(){this.policy.audioReceiver=receiverPolicy(this.audio?.receiver,'audio');this.policy.videoReceiver=receiverPolicy(this.video?.receiver,'video');}
 async tuneSender(sender,kind){if(!sender?.getParameters||!sender?.setParameters)return;try{let p=sender.getParameters();if(!p.encodings?.length)return;
   for(const e of p.encodings){e.maxBitrate=kind==='audio'?32000:650000;e.priority=kind==='audio'?'high':'low';e.networkPriority=kind==='audio'?'high':'low';if(kind==='video')e.maxFramerate=12;}
   if(kind==='video')p.degradationPreference='maintain-framerate';
   try{await sender.setParameters(p);this.policy[kind+'Sender']='priority+bitrate';}
   catch(_){p=sender.getParameters();if(!p.encodings?.length)return;for(const e of p.encodings){e.maxBitrate=kind==='audio'?32000:650000;if(kind==='video')e.maxFramerate=12;}await sender.setParameters(p);this.policy[kind+'Sender']='bitrate';}
  }catch(e){this.policy[kind+'Sender']='unsupported: '+e.name;}}
 async tuneSenders(){await this.tuneSender(this.audio?.sender,'audio');if(this.screenTrack)await this.tuneSender(this.video?.sender,'video');}
 async send(b){if(!this.closed)try{await this.o.send(b);}catch(e){this.o.onError?.(e);}}
 serial(fn){const job=this.queue.then(()=>{if(!this.closed)return fn();});this.queue=job.catch(e=>this.o.onError?.(e));return job;}
 async start(stream){const t=stream?.getAudioTracks()[0];if(t)try{t.contentHint='speech';}catch(_){}await this.audio.sender.replaceTrack(t||null);if(t&&this.audio.sender.setStreams)this.audio.sender.setStreams(stream);this.started=true;await this.tuneSenders();if(this.o.initiator)await this.offer();}
 offer(restart=false){return this.serial(async()=>{if(!this.started||this.pc.signalingState!=='stable')return;try{this.makingOffer=true;const d=audioDescription(await this.pc.createOffer(restart?{iceRestart:true}:{}));await this.pc.setLocalDescription(d);await this.send({kind:'description',description:this.pc.localDescription});}finally{this.makingOffer=false;}});}
 receive(b){return this.serial(async()=>{
  if(b.kind==='ice'&&b.candidate){if(!this.pc.remoteDescription){if(this.pendingIce.length<128)this.pendingIce.push(b.candidate);return;}if(!this.ignoreOffer)await this.pc.addIceCandidate(b.candidate);return;}
  if(b.kind!=='description'||!b.description||!['offer','answer'].includes(b.description.type))return;
  const d=b.description,collision=d.type==='offer'&&(this.makingOffer||this.pc.signalingState!=='stable');this.ignoreOffer=!this.o.polite&&collision;if(this.ignoreOffer)return;
  if(collision&&this.pc.signalingState!=='stable')await this.pc.setLocalDescription({type:'rollback'});
  await this.pc.setRemoteDescription(d);this.ignoreOffer=false;this.applyReceivers();
  for(const c of this.pendingIce.splice(0))try{await this.pc.addIceCandidate(c);}catch(e){this.o.onError?.(e);}
  if(d.type==='offer'){const answer=audioDescription(await this.pc.createAnswer());await this.pc.setLocalDescription(answer);await this.send({kind:'description',description:this.pc.localDescription});this.canOffer=true;}
  await this.tuneSenders();
 });}
 async setScreen(stream){if(this.closed)return;const track=stream?.getVideoTracks()[0]||null;this.screenTrack=track;if(track)try{track.contentHint='motion';}catch(_){}await this.video.sender.replaceTrack(track);if(track&&this.video.sender.setStreams)this.video.sender.setStreams(stream);if(track)await this.tuneSender(this.video.sender,'video');}
 monitor(){if(this.timer)return;let expected=now()+1000;this.timer=setInterval(()=>{const at=now(),lag=Math.max(0,at-expected);expected=at+1000;this.sample(lag).catch(()=>{});},1000);}
 async sample(lag=0){if(this.closed)return this.lastStats||{state:'closed'};if(this.statsJob)return this.statsJob;
  this.statsJob=(async()=>{const all=await this.pc.getStats();if(this.closed)return this.lastStats||{state:'closed'};const s=this.statsWindow.read(all,this.pc.connectionState,lag);s.policy=JSON.parse(JSON.stringify(this.policy));this.lastStats=s;this.sampledAt=now();this.history.push(s);if(this.history.length>60)this.history.shift();this.o.onStats?.(s);return s;})();
  try{return await this.statsJob;}finally{this.statsJob=null;}
 }
 async stats(){return this.lastStats&&now()-this.sampledAt<900?this.lastStats:this.sample();}
 close(){if(this.closed)return;this.closed=true;clearInterval(this.timer);this.pendingIce=[];this.pc.ontrack=this.pc.onicecandidate=this.pc.onconnectionstatechange=this.pc.onnegotiationneeded=null;this.pc.close();this.audioStream.getTracks().forEach(t=>t.stop());this.videoStream.getTracks().forEach(t=>t.stop());}
}
class VoiceRoom{
 constructor(o){this.o=o;this.instance=global.crypto?.randomUUID?.()||String(Date.now())+Math.random().toString(36).slice(2);this.peers=new Map();this.closed=false;this.screen=null;this.pendingPackets=[];}
 async start(stream){if(this.closed)return;this.stream=stream;await this.hello();for(const [sender,b] of this.pendingPackets.splice(0))await this.packet(sender,b);this.timer=setInterval(()=>{this.hello().catch(e=>this.o.onError?.(e));for(const[p,e]of this.peers)if(Date.now()-e.seen>25000){e.call.close();this.peers.delete(p);this.o.onLeave?.(p);}},6000);}
 hello(){return this.o.send({type:'VOICE44',body:{act:'hello',instance:this.instance,room:this.o.room}});}
 async packet(sender,b){if(this.closed||!b||sender===this.o.pub||b.room!==this.o.room||!this.o.allowed(sender))return;if(!this.stream){if(this.pendingPackets.length<128)this.pendingPackets.push([sender,b]);return;}
  if(b.act==='hello'&&typeof b.instance==='string'&&b.instance.length<120){let e=this.peers.get(sender);if(e&&e.instance===b.instance){e.seen=Date.now();return;}if(e)e.call.close();if(this.peers.size>=16)return;const sid=[this.o.pub+':'+this.instance,sender+':'+b.instance].sort().join('|');const call=new MediaCall({initiator:this.o.pub<sender,polite:this.o.pub>sender,iceServers:this.o.iceServers,send:m=>this.o.send({type:'VOICE44',body:{act:'media',room:this.o.room,target:sender,sid,media:m}}),onAudio:s=>this.o.onAudio(sender,s),onVideo:s=>this.o.onVideo(sender,s),onState:s=>this.o.onState?.(sender,s),onStats:s=>this.o.onStats?.(sender,s),onError:e=>this.o.onError?.(e)});e={call,sid,instance:b.instance,seen:Date.now(),ready:false,pending:[]};this.peers.set(sender,e);await this.hello();await call.start(this.stream);e.ready=true;for(const m of e.pending.splice(0))await call.receive(m);if(this.screen)await call.setScreen(this.screen);}
  else if(b.act==='media'&&b.target===this.o.pub){const e=this.peers.get(sender);if(e&&e.sid===b.sid){e.seen=Date.now();if(e.ready)await e.call.receive(b.media||{});else if(e.pending.length<128)e.pending.push(b.media||{});}}
  else if(b.act==='screen-stop'&&this.peers.get(sender)?.instance===b.instance)this.o.onVideo(sender,null);
  else if(b.act==='leave'){const e=this.peers.get(sender);if(e&&e.instance===b.instance){e.call.close();this.peers.delete(sender);this.o.onLeave?.(sender);}}
 }
 async setScreen(s){this.screen=s;await Promise.all([...this.peers.values()].map(e=>e.call.setScreen(s)));if(!s)await this.o.send({type:'VOICE44',body:{act:'screen-stop',instance:this.instance,room:this.o.room}});}
 close(){if(this.closed)return;this.o.send({type:'VOICE44',body:{act:'leave',instance:this.instance,room:this.o.room}}).catch(()=>{});this.closed=true;clearInterval(this.timer);for(const e of this.peers.values())e.call.close();this.peers.clear();}
}
global.SotaMedia={MediaCall,VoiceRoom,DEFAULT_ICE,AUDIO_CONSTRAINTS,SCREEN_CONSTRAINTS,StatsWindow,receiverPolicy,audioDescription};
})(window);
