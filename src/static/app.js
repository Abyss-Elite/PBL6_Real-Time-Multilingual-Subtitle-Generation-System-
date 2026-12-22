const $ = (id) => document.getElementById(id);
let active = false, sessionId = null, nextChunkId = 1, context = null, stream = null, processor = null, sourceNode = null, eventSource = null;
let chunks = [], sending = false, pcmRemainder = new Uint8Array(0), seenSegments = new Set(), nextSegment = 1, segmentBuffer = new Map();
const base = () => ($('base').value.trim() || window.SUBTITLE_BE_URL || '').replace(/\/$/, '');
const authHeaders = () => ({'X-User-ID': $('user').value});
function status(message, error=false){$('status').textContent=message;$('status').className=error?'error':'';}
function resample(input, fromRate, toRate){
  if(fromRate===toRate)return input;
  const ratio=fromRate/toRate, length=Math.floor(input.length/ratio), output=new Float32Array(length);
  for(let i=0;i<length;i++){const pos=i*ratio, left=Math.floor(pos), right=Math.min(left+1,input.length-1), frac=pos-left;output[i]=input[left]*(1-frac)+input[right]*frac;}
  return output;
}
function encodePcm(samples){const out=new ArrayBuffer(samples.length*2), view=new DataView(out);for(let i=0;i<samples.length;i++){const s=Math.max(-1,Math.min(1,samples[i]));view.setInt16(i*2,s<0?s*32768:s*32767,true);}return new Uint8Array(out);}
async function sendChunk(bytes,id){
  const headers={...authHeaders(),'X-Session-ID':sessionId,'X-Chunk-ID':String(id),'X-Source-Lang':$('source').value,'X-Target-Lang':$('target').value,'Content-Type':'application/octet-stream'};
  let delay=250;
  for(let attempt=0;attempt<4&&active;attempt++){
    try{const response=await fetch(`${base()}/api/audio/chunks`,{method:'POST',headers,body:bytes});if(response.status===409){throw Object.assign(new Error(await response.text()),{fatal:true});}if(!response.ok)throw new Error(`HTTP ${response.status}: ${await response.text()}`);return await response.json();}
    catch(error){if(error.fatal||attempt===3){if(active){status(error.message,true);await stopSession(true);}return null;}await new Promise(r=>setTimeout(r,delay));delay*=2;}
  }
}
async function flush(){if(sending||!active)return;sending=true;try{while(chunks.length&&active){const bytes=chunks.shift(),id=nextChunkId++;const response=await sendChunk(bytes,id);if(response)status(`Đang hoạt động · chunk ${id} · ${response.status}`);}}finally{sending=false;}}
function display(event){let item;try{item=JSON.parse(event.data)}catch{return}if(!active||item.session_id!==sessionId||seenSegments.has(item.segment_id))return;segmentBuffer.set(item.segment_id,item);while(segmentBuffer.has(nextSegment)){const row=segmentBuffer.get(nextSegment);segmentBuffer.delete(nextSegment++);seenSegments.add(row.segment_id);const div=document.createElement('article');div.className='caption';const src=document.createElement('div');src.className='src';src.textContent=`${row.source_lang}: ${row.source_text}`;const dst=document.createElement('div');dst.className='dst';dst.textContent=`${row.target_lang}: ${row.translated_text}`;div.append(src,dst);$('captions').append(div);}}
async function stopSession(fromError=false){if(!active)return;const id=sessionId;active=false;$('start').disabled=false;$('stop').disabled=true;try{if(processor)processor.disconnect();if(sourceNode)sourceNode.disconnect();if(context)await context.close();if(stream)stream.getTracks().forEach(t=>t.stop());if(eventSource)eventSource.close();}catch{}chunks=[];if(id){fetch(`${base()}/api/sessions/stop`,{method:'POST',headers:{...authHeaders(),'Content-Type':'application/json'},body:JSON.stringify({session_id:id})}).catch(()=>{});}if(!fromError)status('Đã dừng phiên. Phụ đề đã hiển thị được giữ lại.');}
$('start').onclick=async()=>{
  $('start').disabled=true;status('Đang tạo phiên…');
  try{
    if(!base())throw new Error('Nhập URL máy BE hoặc cấu hình window.SUBTITLE_BE_URL.');
    const response=await fetch(`${base()}/api/sessions/start`,{method:'POST',headers:{...authHeaders(),'Content-Type':'application/json'},body:JSON.stringify({source_lang:$('source').value,target_lang:$('target').value})});if(!response.ok)throw new Error(await response.text());const data=await response.json();sessionId=data.session_id;nextChunkId=1;nextSegment=1;segmentBuffer.clear();seenSegments.clear();active=true;
    eventSource=new EventSource(`${base()}/api/sessions/${encodeURIComponent(sessionId)}/events?user_id=${encodeURIComponent($('user').value)}`);eventSource.onmessage=display;eventSource.onerror=()=>{if(active)status('Mất kết nối phụ đề. Audio vẫn đang thu.',true)};
    stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}});context=new AudioContext();await context.resume();sourceNode=context.createMediaStreamSource(stream);processor=context.createScriptProcessor(4096,1,1);pcmRemainder=new Uint8Array(0);processor.onaudioprocess=(event)=>{if(!active)return;const pcm=resample(event.inputBuffer.getChannelData(0),context.sampleRate,16000);const fresh=encodePcm(pcm);const bytes=new Uint8Array(pcmRemainder.length+fresh.length);bytes.set(pcmRemainder);bytes.set(fresh,pcmRemainder.length);let offset=0;for(;offset+3200<=bytes.length;offset+=3200)chunks.push(bytes.slice(offset,offset+3200));pcmRemainder=bytes.slice(offset);if(chunks.length>100){status('Mạng chậm: vượt giới hạn audio buffer.',true);stopSession(true);return;}flush();};sourceNode.connect(processor);const mute=context.createGain();mute.gain.value=0;processor.connect(mute);mute.connect(context.destination);$('stop').disabled=false;status(`Đang hoạt động · session ${sessionId}`);
  }catch(error){const failedSession=sessionId;active=false;$('start').disabled=false;$('stop').disabled=true;status(error.message,true);if(stream)stream.getTracks().forEach(t=>t.stop());if(context)await context.close().catch(()=>{});if(failedSession)fetch(`${base()}/api/sessions/stop`,{method:'POST',headers:{...authHeaders(),'Content-Type':'application/json'},body:JSON.stringify({session_id:failedSession})}).catch(()=>{});}
};
$('stop').onclick=()=>stopSession();
