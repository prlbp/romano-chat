const $ = s => document.querySelector(s);
const screens = [...document.querySelectorAll(".screen")];
const chatEl = $("#chat");
let history = JSON.parse(localStorage.getItem("romanoHistory") || "null") || [
  {role:"assistant",content:"Эй. Ты там вообще живая? Я тебе уже три сообщения отправил, чёрт возьми."},
  {role:"assistant",content:"...Ладно, можешь не отвечать. Мне просто скучно."}
];
let busy = false;

function showApp(name){
  screens.forEach(s=>s.classList.toggle("hidden",s.id!==name));
  if(name==="telegram") renderChat();
}
document.querySelectorAll("[data-app]").forEach(b=>b.addEventListener("click",()=>showApp(b.dataset.app)));
document.querySelectorAll("[data-home]").forEach(b=>b.addEventListener("click",()=>showApp("home")));
function timeNow(){return new Date().toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"});}
function renderChat(){
  chatEl.innerHTML="";
  history.forEach(m=>{
    const row=document.createElement("div"); row.className="bubble-row "+(m.role==="user"?"me":"");
    const bubble=document.createElement("div"); bubble.className="bubble";
    const text=document.createElement("span"); text.textContent=m.content;
    const time=document.createElement("small"); time.className="time"; time.textContent=m.time||timeNow();
    bubble.append(text,time);row.append(bubble);chatEl.append(row);
  });
  chatEl.scrollTop=chatEl.scrollHeight;
  localStorage.setItem("romanoHistory",JSON.stringify(history));
}
function addMessage(role,content){history.push({role,content,time:timeNow()});renderChat();}
async function sendMessage(text){
  if(!text.trim()||busy)return;
  addMessage("user",text.trim());
  $("#message").value="";
  busy=true;$("#send").disabled=true;$("#typing").classList.remove("hidden");$("#online").textContent="печатает…";
  try{
    const res=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({messages:history.map(m=>({role:m.role,content:m.content})),mood:$("#mood").selectedOptions[0].textContent})});
    const data=await res.json();
    if(!res.ok) throw new Error(data.error||"Не удалось получить ответ");
    addMessage("assistant",data.reply);
  }catch(err){
    addMessage("assistant","(Сообщение не отправилось: "+err.message+". Проверь подключение API в инструкции.)");
  }finally{
    busy=false;$("#send").disabled=false;$("#typing").classList.add("hidden");$("#online").textContent="в сети";$("#message").focus();
  }
}
$("#composer").addEventListener("submit",e=>{e.preventDefault();sendMessage($("#message").value);});
$("#message").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();$("#composer").requestSubmit();}});
$("#notesText").value=localStorage.getItem("romanoNotes")||"";
$("#notesText").addEventListener("input",()=>localStorage.setItem("romanoNotes",$("#notesText").value));
$("#userName").value=localStorage.getItem("romanoName")||"";
$("#userName").addEventListener("input",()=>localStorage.setItem("romanoName",$("#userName").value));
$("#clearChat").addEventListener("click",()=>{if(confirm("Очистить всю переписку?")){history=[];renderChat();}});
async function checkApi(){
  try{
    const r=await fetch("/api/health");const d=await r.json();
    $("#apiStatus").textContent=d.configured?`Подключено · модель ${d.model}`:"API-ключ пока не настроен. См. README.";
    $("#apiStatus").style.color=d.configured?"#9fe0b0":"#ffd18a";
  }catch{$("#apiStatus").textContent="Сервер не отвечает.";}
}
checkApi();
function overlay(title,body){$("#overlayContent").innerHTML=`<h2>${title}</h2><p>${body}</p>`;$("#overlay").classList.remove("hidden");}
$("#closeOverlay").addEventListener("click",()=>$("#overlay").classList.add("hidden"));
document.querySelectorAll("[data-story]").forEach(b=>b.addEventListener("click",()=>overlay("История · "+b.dataset.story,"Романо выложил фотографию из своего дня. «Не задавай глупых вопросов, просто красиво, ясно?»")));
document.querySelectorAll("[data-post]").forEach(b=>b.addEventListener("click",()=>overlay("romano_vargas · публикация","«Наконец-то нормальная еда. Если кто-то снова назовёт это просто пастой из банки — заблокирую.» <br><br>♡ 86 отметок «Нравится»")));
$("#bigClock").textContent=$("#clock").textContent=timeNow();
setInterval(()=>{$("#bigClock").textContent=$("#clock").textContent=timeNow();},30000);
$("#date").textContent=new Date().toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"});
renderChat();