// SOTA 4.4: standards-based WebRTC media, independent from message/data peers.
(function(global){'use strict';
const DEFAULT_ICE=[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun.cloudflare.com:3478'}];
class MediaCall{
 constructor(o){this.o=o;this.closed=false;this.started=false;this.makingOffer=false;this.ignoreOffer=false;this.pendingIce=[];this.queue=Promise.resolve();this.audioStream=new MediaStream();this.videoStream=new MediaStream();this.pc=new RTCPeerConnection({iceServers:o.iceServers||DEFAULT_ICE,bundlePolicy:'max-bundle'});this.audio=this.pc.addTransceiver('audio',{direction:'sendrecv'});this.video=this.pc.addTransceiver('video',{direction:'sendrecv'});this.canOffer=!!o.initiator;
  this.pc.onicecandidate=e=>{if(e.candidate&&!this.closed)this.send({kind:'ice',candidate:e.candidate.toJSON?e.candidate.toJSON():e.candidate});};
  this.pc.ontrack=e=>{const stream=e.track.kind==='audio'?this.audioStream:this.videoStream;if(!stream.getTracks().some(t=>t.id===e.track.id))stream.addTrack(e.track);if(e.track.kind==='audio')o.onAudio?.(stream);else{if(!e.track.muted)o.onVideo?.(stream);e.track.onunmute=()=>o.onVideo?.(stream);e.track.onended=()=>o.onVideo?.(null);}};
  this.pc.onconnectionstatechange=()=>{if(this.closed)return;const s=this.pc.connectionState;o.onState?.(s);if(s==='failed'&&!this.restarted){this.restarted=true;this.pc.restartIce?.();if(this.canOffer)this.offer(true);}};
  this.pc.onnegotiationneeded=()=>{if(this.started&&this.canOffer)this.offer();};
 }
 async send(b){if(!this.closed)try{await this.o.send(b);}catch(e){this.o.onError?.(e);}}
 serial(fn){const job=this.queue.then(()=>{if(!this.closed)return fn();});this.queue=job.catch(e=>this.o.onError?.(e));return job;}
 async start(stream){const t=stream?.getAudioTracks()[0];await this.audio.sender.replaceTrack(t||null);if(t&&this.audio.sender.setStreams)this.audio.sender.setStreams(stream);this.started=true;if(this.o.initiator)await this.offer();}
 offer(restart=false){return this.serial(async()=>{if(!this.started||this.pc.signalingState!=='stable')return;try{this.makingOffer=true;const d=await this.pc.createOffer(restart?{iceRestart:true}:{});await this.pc.setLocalDescription(d);await this.send({kind:'description',description:this.pc.localDescription});}finally{this.makingOffer=false;}});}
 receive(b){return this.serial(async()=>{
  if(b.kind==='ice'&&b.candidate){if(!this.pc.remoteDescription){if(this.pendingIce.length<128)this.pendingIce.push(b.candidate);return;}if(!this.ignoreOffer)await this.pc.addIceCandidate(b.candidate);return;}
  if(b.kind!=='description'||!b.description||!['offer','answer'].includes(b.description.type))return;
  const d=b.description,collision=d.type==='offer'&&(this.makingOffer||this.pc.signalingState!=='stable');this.ignoreOffer=!this.o.polite&&collision;if(this.ignoreOffer)return;
  if(collision&&this.pc.signalingState!=='stable')await this.pc.setLocalDescription({type:'rollback'});
  await this.pc.setRemoteDescription(d);this.ignoreOffer=false;
  for(const c of this.pendingIce.splice(0))try{await this.pc.addIceCandidate(c);}catch(e){this.o.onError?.(e);}
  if(d.type==='offer'){const answer=await this.pc.createAnswer();await this.pc.setLocalDescription(answer);await this.send({kind:'description',description:this.pc.localDescription});this.canOffer=true;}
 });}
 async setScreen(stream){if(this.closed)return;const track=stream?.getVideoTracks()[0]||null;await this.video.sender.replaceTrack(track);if(track&&this.video.sender.setStreams)this.video.sender.setStreams(stream);if(track&&this.video.sender.getParameters){try{const p=this.video.sender.getParameters();if(!p.encodings?.length)p.encodings=[{}];p.encodings[0].maxBitrate=1500000;p.encodings[0].maxFramerate=12;await this.video.sender.setParameters(p);}catch(_){}}}
 async stats(){const all=await this.pc.getStats();let sent=0,received=0,packets=0,level=0,relayCandidateAvailable=false,pairId=null,pair=null;
  all.forEach(s=>{if(s.type==='outbound-rtp'&&(s.kind==='audio'||s.mediaType==='audio'))sent+=s.bytesSent||0;if(s.type==='inbound-rtp'&&(s.kind==='audio'||s.mediaType==='audio')){received+=s.bytesReceived||0;packets+=s.packetsReceived||0;level=s.audioLevel||0;}if(s.type==='local-candidate'&&s.candidateType==='relay')relayCandidateAvailable=true;if(s.type==='transport'&&s.selectedCandidatePairId)pairId=s.selectedCandidatePairId;if(s.type==='candidate-pair'&&s.state==='succeeded'&&(s.selected||s.nominated))pair=s;});
  if(pairId)pair=all.get(pairId)||pair;const local=pair?all.get(pair.localCandidateId):null,remote=pair?all.get(pair.remoteCandidateId):null;const relay=local||remote?local?.candidateType==='relay'||remote?.candidateType==='relay':null;return{state:this.pc.connectionState,sent,received,packets,level,relay,relayCandidateAvailable};}

 close(){if(this.closed)return;this.closed=true;this.pendingIce=[];this.pc.ontrack=this.pc.onicecandidate=this.pc.onconnectionstatechange=this.pc.onnegotiationneeded=null;this.pc.close();this.audioStream.getTracks().forEach(t=>t.stop());this.videoStream.getTracks().forEach(t=>t.stop());}
}
class VoiceRoom{
 constructor(o){this.o=o;this.instance=global.crypto?.randomUUID?.()||String(Date.now())+Math.random().toString(36).slice(2);this.peers=new Map();this.closed=false;this.screen=null;this.pendingPackets=[];}
 async start(stream){if(this.closed)return;this.stream=stream;await this.hello();for(const [sender,b] of this.pendingPackets.splice(0))await this.packet(sender,b);this.timer=setInterval(()=>{this.hello().catch(e=>this.o.onError?.(e));for(const[p,e]of this.peers)if(Date.now()-e.seen>25000){e.call.close();this.peers.delete(p);this.o.onLeave?.(p);}},6000);}
 hello(){return this.o.send({type:'VOICE44',body:{act:'hello',instance:this.instance,room:this.o.room}});}
 async packet(sender,b){if(this.closed||!b||sender===this.o.pub||b.room!==this.o.room||!this.o.allowed(sender))return;if(!this.stream){if(this.pendingPackets.length<128)this.pendingPackets.push([sender,b]);return;}
  if(b.act==='hello'&&typeof b.instance==='string'&&b.instance.length<120){let e=this.peers.get(sender);if(e&&e.instance===b.instance){e.seen=Date.now();return;}if(e)e.call.close();if(this.peers.size>=16)return;const sid=[this.o.pub+':'+this.instance,sender+':'+b.instance].sort().join('|');const call=new MediaCall({initiator:this.o.pub<sender,polite:this.o.pub>sender,iceServers:this.o.iceServers,send:m=>this.o.send({type:'VOICE44',body:{act:'media',room:this.o.room,target:sender,sid,media:m}}),onAudio:s=>this.o.onAudio(sender,s),onVideo:s=>this.o.onVideo(sender,s),onState:s=>this.o.onState?.(sender,s),onError:e=>this.o.onError?.(e)});e={call,sid,instance:b.instance,seen:Date.now(),ready:false,pending:[]};this.peers.set(sender,e);await this.hello();await call.start(this.stream);e.ready=true;for(const m of e.pending.splice(0))await call.receive(m);if(this.screen)await call.setScreen(this.screen);}
  else if(b.act==='media'&&b.target===this.o.pub){const e=this.peers.get(sender);if(e&&e.sid===b.sid){e.seen=Date.now();if(e.ready)await e.call.receive(b.media||{});else if(e.pending.length<128)e.pending.push(b.media||{});}}
  else if(b.act==='screen-stop'&&this.peers.get(sender)?.instance===b.instance)this.o.onVideo(sender,null);
  else if(b.act==='leave'){const e=this.peers.get(sender);if(e&&e.instance===b.instance){e.call.close();this.peers.delete(sender);this.o.onLeave?.(sender);}}
 }
 async setScreen(s){this.screen=s;await Promise.all([...this.peers.values()].map(e=>e.call.setScreen(s)));if(!s)await this.o.send({type:'VOICE44',body:{act:'screen-stop',instance:this.instance,room:this.o.room}});}
 close(){if(this.closed)return;this.o.send({type:'VOICE44',body:{act:'leave',instance:this.instance,room:this.o.room}}).catch(()=>{});this.closed=true;clearInterval(this.timer);for(const e of this.peers.values())e.call.close();this.peers.clear();}
}
global.SotaMedia={MediaCall,VoiceRoom,DEFAULT_ICE};
})(window);
