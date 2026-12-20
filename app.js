const $ = s => document.querySelector(s);
let mode = "login", currentUser = null, game = null, selectedLocation = "harbour", selectedCharacter = "jonas";
const clueInfo = {
  "untouched-boat":["The Untouched Boat","The boat is secured and dry. Nothing suggests a hurried departure.","THE HARBOUR"],
  "blue-lantern":["The Blue Lantern","A blue lantern has fresh wax beneath it. Someone used it recently to mark a route.","NIGHT MARKET"],
  "frozen-clock":["The Frozen Clock","The hands were deliberately held in place. The stopped time is a signal, not a malfunction.","CLOCKTOWER"],
  "altered-map":["The Altered Map","A section of the map has been changed. A faint mark connects the old well to a passage beneath the city.","MAP ROOM"],
  "hidden-passage":["The Hidden Passage","The passage leads to a concealed room. Someone has been living here recently, and a fresh copy of Elias's map is on the table.","UNDERGROUND"]
};
const characters = [
  {id:"jonas",name:"Jonas",role:"HARBOURMASTER"},
  {id:"mira",name:"Mira",role:"MARKET VENDOR"},
  {id:"visitor",name:"Grey-Coated Visitor",role:"UNKNOWN VISITOR"}
];
async function api(url, data) {
  const r = await fetch(url,{method:data?"POST":"GET",headers:data?{"Content-Type":"application/json"}:{},body:data?JSON.stringify(data):undefined});
  const j = await r.json();
  if(!r.ok) throw new Error(j.error || "Something went wrong.");
  return j;
}
function authMode(next){mode=next;$("#authTitle").textContent=mode==="login"?"Return to the unknown.":"Create your investigator profile.";$("#authSub").textContent=mode==="login"?"Sign in to continue your investigation.":"Your discoveries will be saved to your own account.";$("#usernameField").classList.toggle("hidden",mode==="login");$("#authSubmit").innerHTML=mode==="login"?"Sign in <span>↗</span>":"Create account <span>↗</span>";$("#switchText").textContent=mode==="login"?"New to BEYOND?":"Already have an account?";$("#switchMode").textContent=mode==="login"?"Create an account":"Sign in";$("#authError").textContent="";}
$("#switchMode").onclick=()=>authMode(mode==="login"?"register":"login");
$("#authForm").onsubmit=async e=>{e.preventDefault();$("#authError").textContent="";const f=new FormData(e.target);const body=Object.fromEntries(f.entries());try{const j=await api(mode==="login"?"/api/login":"/api/register",body);currentUser=j.user;await enterGame();}catch(err){$("#authError").textContent=err.message;}};
async function enterGame(){const j=await api("/api/game");game=j;$("#authScreen").classList.add("hidden");$("#app").classList.remove("hidden");$("#playerName").textContent=currentUser.username;$("#avatar").textContent=currentUser.username[0].toUpperCase();$("#engineStatus").textContent=j.aiEnabled?"AI CHARACTER LINK ACTIVE":"SCRIPTED CHARACTER MODE";renderAll();}
async function boot(){try{const j=await api("/api/me");if(j.user){currentUser=j.user;await enterGame();}}catch{}}
$("#logoutBtn").onclick=async()=>{await api("/api/logout",{}).catch(()=>{});location.reload();};
function setTab(tab){document.querySelectorAll(".tab-panel").forEach(x=>x.classList.add("hidden"));$("#tab-"+tab).classList.remove("hidden");document.querySelectorAll(".nav-item").forEach(x=>x.classList.toggle("active",x.dataset.tab===tab));if(tab==="evidence")renderEvidence();if(tab==="people")renderPeople();if(tab==="deduction")renderDeduction();}
document.querySelectorAll(".nav-item").forEach(b=>b.onclick=()=>setTab(b.dataset.tab));
function renderAll(){renderLocations();renderEvidence();renderPeople();renderDeduction();}
function renderLocations(){
 const wrap=$("#locations");wrap.innerHTML="";
 game.case.locations.forEach((l,i)=>{const locked=l.locked&&!(game.state.clues.includes("altered-map")&&game.state.clues.includes("blue-lantern"));const b=document.createElement("button");b.className="location-card"+(locked?" locked":"")+(selectedLocation===l.id?" selected":"");b.innerHTML=`<span class="location-number">0${i+1}</span>${locked?'<span class="lock">⌑</span>':""}<b>${l.name}</b><small>${game.state.visited.includes(l.id)?"VISITED":"UNEXPLORED"}</small>`;b.disabled=locked;b.onclick=()=>selectLocation(l.id);wrap.appendChild(b);});
 $("#visitedCount").textContent=String(game.state.visited.length).padStart(2,"0");$("#clueCount").textContent=game.state.clues.length;
 selectLocation(selectedLocation,false);
}
function selectLocation(id,refresh=true){selectedLocation=id;const l=game.case.locations.find(x=>x.id===id);if(!l)return;$("#sceneTitle").textContent=l.name;$("#sceneDesc").textContent=l.desc;const actions=$("#sceneActions");actions.innerHTML="";l.actions.forEach(a=>{const b=document.createElement("button");b.className="secondary";b.textContent=a.title;b.onclick=()=>investigate(id,a.id);actions.appendChild(b);});if(refresh)renderLocationsOnly();}
function renderLocationsOnly(){document.querySelectorAll(".location-card").forEach(b=>b.classList.toggle("selected",b.querySelector("b")?.textContent===game.case.locations.find(x=>x.id===selectedLocation)?.name));}
async function investigate(locationId,actionId){try{const j=await api("/api/action",{locationId,actionId});game.state=j.state;$("#resultBox").classList.remove("hidden");$("#resultBox").textContent=j.result+(j.newClue?" New evidence added to your case file.":"");renderAll();}catch(e){$("#resultBox").classList.remove("hidden");$("#resultBox").textContent=e.message;}}
function renderEvidence(){const wrap=$("#evidenceList");wrap.innerHTML="";if(!game.state.clues.length){wrap.innerHTML='<div class="empty-state">No evidence collected yet. Explore the city to begin building your case.</div>';return;}game.state.clues.forEach(id=>{const c=clueInfo[id];const d=document.createElement("article");d.className="evidence-card";d.innerHTML=`<div class="eyebrow">${c[2]}</div><h3>${c[0]}</h3><p>${c[1]}</p>`;wrap.appendChild(d);});$("#notesList").innerHTML=game.state.notes.map(n=>`<div class="note-item">${escapeHtml(n.text)}</div>`).join("");}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
$("#noteForm").onsubmit=async e=>{e.preventDefault();try{const j=await api("/api/notes",{note:$("#noteInput").value});game.state=j.state;$("#noteInput").value="";renderEvidence();}catch(err){alert(err.message);}};
function renderPeople(){const list=$("#characterList");list.innerHTML="";characters.forEach(c=>{const b=document.createElement("button");b.className="character-button"+(selectedCharacter===c.id?" active":"");b.innerHTML=`<b>${c.name}</b><small>${c.role}</small>`;b.onclick=()=>{selectedCharacter=c.id;renderPeople();$("#chatName").textContent=c.name;$("#chatRole").textContent=c.role;$("#chatAvatar").textContent=c.name[0];$("#chatMessages").innerHTML='<div class="chat-welcome">Conversation begins here. Ask a clear question and pay attention to what is left unsaid.</div>';};list.appendChild(b);});const c=characters.find(x=>x.id===selectedCharacter);$("#chatName").textContent=c.name;$("#chatRole").textContent=c.role;$("#chatAvatar").textContent=c.name[0];}
$("#chatForm").onsubmit=async e=>{e.preventDefault();const input=$("#chatInput"),message=input.value.trim();if(!message)return;appendBubble("user",message);input.value="";const wait=appendBubble("character","…");try{const j=await api("/api/chat",{characterId:selectedCharacter,message});wait.textContent=j.reply;$("#aiNote").textContent=j.aiUsed?"AI character dialogue · anchored to canonical case facts":"Scripted character response · configure an AI key to enable dynamic dialogue";}catch(err){wait.textContent=err.message;}};
function appendBubble(type,text){const d=document.createElement("div");d.className="bubble "+type;d.textContent=text;$("#chatMessages").appendChild(d);$("#chatMessages").scrollTop=$("#chatMessages").scrollHeight;return d;}
function renderDeduction(){if(game.state.ending){$("#deductionResult").classList.remove("hidden");$("#deductionResult").className="deduction-result "+(game.state.ending==="solved"?"good":"bad");$("#deductionResult").textContent=game.state.ending==="solved"?"Case solved. Your conclusion is recorded in your personal investigation.":"Your last deduction did not fit the evidence. You can submit another theory.";}}
$("#submitDeduction").onclick=async()=>{try{const j=await api("/api/deduce",{suspect:$("#suspect").value,theory:$("#theory").value});game.state=j.state;$("#deductionResult").classList.remove("hidden");$("#deductionResult").className="deduction-result "+(j.correct?"good":"bad");$("#deductionResult").textContent=j.message;renderAll();}catch(e){$("#deductionResult").classList.remove("hidden");$("#deductionResult").className="deduction-result bad";$("#deductionResult").textContent=e.message;}};
boot();
