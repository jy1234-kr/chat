(() => {
  "use strict";
  const API = (window.CHAT_CONFIG?.API_BASE || "").replace(/\/$/, "");
  const $ = (id) => document.getElementById(id);
  const els = {
    connection:$("connection"), online:$("online"), memberCount:$("member-count"),
    messages:$("messages"), nameRow:$("name-row"), nameForm:$("name-form"),
    nickname:$("nickname"), selfName:$("self-name"), selfAvatar:$("self-avatar"),
    changeName:$("change-name"), message:$("message"), send:$("send"),
    form:$("send-form"), notice:$("notice"), adminOpen:$("admin-open"),
    adminPanel:$("admin-panel"), adminClose:$("admin-close"),
    loginForm:$("login-form"), password:$("admin-password"),
    login:$("admin-login"), actions:$("admin-actions"), reset:$("reset-chat"),
    logout:$("admin-logout"), emoji:$("emoji-button"), mobileMenu:$("mobile-menu"),
    sidebar:document.querySelector(".sidebar")
  };
  let nickname = localStorage.getItem("chat_nickname") || "";
  let socket = null, reconnectTimer = null, connectionId = 0;
  let adminToken = sessionStorage.getItem("chat_admin_token") || "";
  let lastMessageDay = "";

  function note(text) { els.notice.textContent = text || ""; }
  function initials(name) { return [...(name || "?")].slice(0,2).join("").toUpperCase(); }
  function updateProfile() {
    els.selfName.textContent = nickname || "방문자";
    els.selfAvatar.textContent = initials(nickname);
  }
  function timeLabel(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString("ko-KR",{hour:"2-digit",minute:"2-digit"});
  }
  function dayLabel(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("ko-KR",{year:"numeric",month:"long",day:"numeric"});
  }
  function showEmpty(text) {
    els.messages.replaceChildren();
    const empty = document.createElement("div");
    empty.className = "welcome";
    const mark = document.createElement("div"); mark.className = "welcome-icon"; mark.textContent = "#";
    const heading = document.createElement("h2"); heading.textContent = text;
    const desc = document.createElement("p"); desc.textContent = "이 채널에서 첫 번째 메시지를 남겨보세요.";
    empty.append(mark,heading,desc); els.messages.append(empty);
  }
  function renderMessage(m) {
    const day = dayLabel(m.createdAt);
    if (day && day !== lastMessageDay) {
      const divider = document.createElement("div");
      divider.className = "day-divider";
      divider.textContent = day;
      divider.style.cssText = "text-align:center;color:#777e8d;font-size:10px;padding:14px 0;border-bottom:1px solid #292c36;margin-bottom:10px";
      els.messages.append(divider); lastMessageDay = day;
    }
    const item = document.createElement("article"); item.className = "message";
    const avatar = document.createElement("div"); avatar.className = "message-avatar"; avatar.textContent = initials(m.nickname);
    const content = document.createElement("div"); content.className = "message-content";
    const meta = document.createElement("div"); meta.className = "message-meta";
    const name = document.createElement("span"); name.className = "message-name"; name.textContent = m.nickname || "익명";
    const time = document.createElement("time"); time.className = "message-time"; time.textContent = timeLabel(m.createdAt);
    const body = document.createElement("div"); body.className = "message-body"; body.textContent = m.text || "";
    meta.append(name,time); content.append(meta,body); item.append(avatar,content); els.messages.append(item);
    els.messages.scrollTop = els.messages.scrollHeight;
  }
  function setOnline(count) {
    const label = "온라인 " + count + "명";
    els.online.textContent = label; els.memberCount.textContent = String(count);
  }
  function disconnect() {
    clearTimeout(reconnectTimer); reconnectTimer = null; connectionId++;
    const old = socket; socket = null;
    if (old) { old.onclose = null; old.close(); }
    els.connection.classList.remove("online");
    els.message.disabled = true; els.send.disabled = true;
  }
  function connect() {
    if (!API || API.includes("YOUR-WORKER")) { note("채팅 서버 주소가 설정되지 않았습니다."); return; }
    if (!nickname) { els.nameRow.hidden = false; els.message.disabled = true; els.send.disabled = true; return; }
    clearTimeout(reconnectTimer); reconnectTimer = null;
    const old = socket; socket = null; if (old) { old.onclose = null; old.close(); }
    const id = ++connectionId;
    const url = API.replace(/^http/,"ws") + "/ws?nickname=" + encodeURIComponent(nickname);
    const current = new WebSocket(url); socket = current;
    current.addEventListener("open",() => {
      if (socket !== current || id !== connectionId) return;
      els.connection.classList.add("online"); els.message.disabled = false; els.send.disabled = false; note("");
    });
    current.addEventListener("message",(event) => {
      if (socket !== current || id !== connectionId) return;
      let data; try { data = JSON.parse(event.data); } catch { return; }
      if (data.type === "history") {
        els.messages.replaceChildren(); lastMessageDay = "";
        if (!Array.isArray(data.messages) || !data.messages.length) showEmpty("일반 채널에 오신 것을 환영합니다");
        else data.messages.forEach(renderMessage);
      } else if (data.type === "message") {
        if (els.messages.querySelector(".welcome")) { els.messages.replaceChildren(); lastMessageDay = ""; }
        renderMessage(data.message || {});
      } else if (data.type === "online") setOnline(Number(data.count) || 0);
      else if (data.type === "reset") { lastMessageDay = ""; showEmpty("채팅 기록이 초기화되었습니다"); }
      else if (data.type === "error") note(data.message || "오류가 발생했습니다.");
    });
    current.addEventListener("close",() => {
      if (socket !== current || id !== connectionId) return;
      socket = null; els.connection.classList.remove("online");
      els.message.disabled = true; els.send.disabled = true;
      note("서버 연결이 끊겼습니다. 다시 연결하는 중…");
      reconnectTimer = setTimeout(() => { if (!socket && id === connectionId) connect(); },2500);
    });
    current.addEventListener("error",() => { if (socket === current) current.close(); });
  }
  els.nameForm.addEventListener("submit",(event) => {
    event.preventDefault(); const value = els.nickname.value.trim();
    if (!value) return note("닉네임을 입력하세요.");
    if ([...value].length > 20) return note("닉네임은 20자 이하여야 합니다.");
    nickname = value; localStorage.setItem("chat_nickname",nickname);
    els.nameRow.hidden = true; updateProfile(); note(""); connect(); els.message.focus();
  });
  els.changeName.addEventListener("click",() => {
    els.nickname.value = nickname; els.nameRow.hidden = false; els.nickname.focus();
  });
  els.form.addEventListener("submit",(event) => {
    event.preventDefault(); const text = els.message.value.trim();
    if (!text) return;
    if (!socket || socket.readyState !== WebSocket.OPEN) return note("서버에 연결된 뒤 전송할 수 있습니다.");
    socket.send(JSON.stringify({type:"message",text})); els.message.value = ""; els.message.focus();
  });
  els.emoji.addEventListener("click",() => {
    const choices = ["😀","😂","😊","👍","❤️","🎉","🤔","🔥"];
    const selected = prompt("추가할 이모지를 입력하세요.\n" + choices.join(" "));
    if (selected) { els.message.value += selected; els.message.focus(); }
  });
  els.mobileMenu.addEventListener("click",() => els.sidebar.classList.toggle("open"));
  els.adminOpen.addEventListener("click",() => { els.adminPanel.hidden = false; updateAdminUI(); els.sidebar.classList.remove("open"); });
  els.adminClose.addEventListener("click",() => { els.adminPanel.hidden = true; });
  els.adminPanel.addEventListener("click",(event) => { if (event.target === els.adminPanel) els.adminPanel.hidden = true; });
  function updateAdminUI() { els.login.hidden = !!adminToken; els.actions.hidden = !adminToken; }
  els.loginForm.addEventListener("submit",async(event) => {
    event.preventDefault();
    try {
      const response = await fetch(API + "/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:els.password.value})});
      const data = await response.json(); if (!response.ok) throw new Error(data.error || "로그인에 실패했습니다.");
      adminToken = data.token; sessionStorage.setItem("chat_admin_token",adminToken); els.password.value = ""; updateAdminUI(); note("관리자 로그인 완료");
    } catch(error) { note(error.message || "로그인에 실패했습니다."); }
  });
  els.reset.addEventListener("click",async() => {
    if (!confirm("모든 채팅 기록을 삭제할까요? 이 작업은 되돌릴 수 없습니다.")) return;
    try {
      const response = await fetch(API + "/api/admin/reset",{method:"POST",headers:{Authorization:"Bearer " + adminToken}});
      const data = await response.json(); if (!response.ok) throw new Error(data.error || "초기화에 실패했습니다.");
      note("채팅 기록을 초기화했습니다.");
    } catch(error) { note(error.message || "초기화에 실패했습니다."); }
  });
  els.logout.addEventListener("click",() => {
    adminToken = ""; sessionStorage.removeItem("chat_admin_token"); updateAdminUI(); note("로그아웃했습니다.");
  });
  updateAdminUI(); updateProfile();
  if (nickname) { els.nameRow.hidden = true; connect(); }
  else { els.nameRow.hidden = false; showEmpty("일반 채널에 오신 것을 환영합니다"); }
  window.addEventListener("beforeunload",disconnect);
})();
