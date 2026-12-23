(() => {
  'use strict';
  const CONFIG_URL = '/api/config';
  const $ = (selector, root=document) => root.querySelector(selector);
  let client = null;
  let currentUser = null;
  let profile = null;
  let pendingConfirmationEmail = '';
  let passwordRecoveryPending = false;
  let resolveReady;
  const ready = new Promise(resolve => { resolveReady = resolve; });
  let resolveUser;
  const userReady = new Promise(resolve => { resolveUser = resolve; });

  function styleAndGate() {
    const shell = $('.app-shell');
    if (shell) shell.style.display = 'none';
    if ($('#lhp-auth-gate')) return;
    const gate = document.createElement('main');
    gate.id = 'lhp-auth-gate';
    gate.innerHTML = '<section class="lhp-auth-card"><div class="lhp-auth-brand">LHP</div><h1>Life &amp; Health Planner</h1><p class="lhp-auth-muted">เข้าสู่ระบบเพื่อเก็บข้อมูลสุขภาพและแผนของคุณอย่างเป็นส่วนตัว</p>' +
      '<section class="lhp-auth-screen" id="lhp-login-screen"><h2>เข้าสู่ระบบ</h2><form id="lhp-login-form"><label>อีเมล<input name="email" type="email" autocomplete="username" required maxlength="254" placeholder="name@example.com"></label><label>รหัสผ่าน<div class="lhp-password-wrap"><input id="lhp-login-password" name="password" type="password" autocomplete="current-password" required minlength="8" maxlength="128" placeholder="รหัสผ่านของคุณ"><button type="button" data-toggle-password="lhp-login-password">แสดง</button></div></label><p class="lhp-auth-muted">ระบบจะจดจำการเข้าสู่ระบบบนอุปกรณ์นี้อย่างปลอดภัย</p><button class="lhp-auth-primary" type="submit" id="lhp-login">เข้าสู่ระบบ</button></form><div class="lhp-auth-links"><button class="lhp-auth-link" type="button" id="lhp-forgot">ลืมรหัสผ่าน?</button><button class="lhp-auth-link" type="button" id="lhp-show-signup">ยังไม่มีบัญชี? สมัครสมาชิก</button></div></section>' +
      '<section class="lhp-auth-screen" id="lhp-signup-screen" hidden><h2>สมัครสมาชิก</h2><form id="lhp-signup-form"><label>ชื่อผู้ใช้<input name="display_name" type="text" autocomplete="nickname" maxlength="60" required placeholder="ชื่อที่ต้องการให้แสดง"></label><label>อีเมล<input name="email" type="email" autocomplete="email" required maxlength="254" placeholder="name@example.com"></label><label>รหัสผ่าน<div class="lhp-password-wrap"><input id="lhp-signup-password" name="password" type="password" autocomplete="new-password" required minlength="8" maxlength="128" placeholder="อย่างน้อย 8 ตัวอักษร"><button type="button" data-toggle-password="lhp-signup-password">แสดง</button></div></label><button class="lhp-auth-primary" type="submit" id="lhp-signup">สร้างบัญชี</button></form><button class="lhp-auth-link" type="button" id="lhp-show-login">มีบัญชีอยู่แล้ว? กลับไปเข้าสู่ระบบ</button></section>' +
      '<section class="lhp-auth-screen" id="lhp-confirm-screen" hidden><h2>ยืนยันอีเมลของคุณ</h2><p class="lhp-auth-muted">เราส่งลิงก์ยืนยันไปที่ <strong id="lhp-confirm-email"></strong> กรุณากดลิงก์ในอีเมลเพื่อเปิดใช้งานบัญชี</p><button class="lhp-auth-primary" type="button" id="lhp-resend-confirm">ส่งลิงก์ยืนยันอีกครั้ง</button><button class="lhp-auth-link" type="button" id="lhp-back-login">กลับไปหน้าเข้าสู่ระบบ</button></section>' +
      '<p id="lhp-auth-message" role="status" aria-live="polite"></p><small>บัญชีแต่ละบัญชีจะเห็นเฉพาะข้อมูลของตนเอง</small></section>';
    const style = document.createElement('style');
    style.textContent = '#lhp-auth-gate{min-height:100vh;display:grid;place-items:center;padding:24px;background:#f4f7f5;color:#20342b;font-family:Tahoma,Arial,sans-serif}#lhp-auth-gate .lhp-auth-card{width:min(100%,430px);background:#fff;border:1px solid #e1e9e4;border-radius:22px;padding:30px;box-shadow:0 18px 55px rgba(30,65,48,.09)}.lhp-auth-brand{width:46px;height:46px;display:grid;place-items:center;background:#24765d;color:#fff;border-radius:14px;font-weight:800;margin-bottom:18px}#lhp-auth-gate h1{font-size:23px;margin:0 0 8px}#lhp-auth-gate h2{font-size:18px;margin:22px 0 14px}#lhp-auth-gate .lhp-auth-muted,#lhp-auth-gate small{color:#718078;font-size:13px;line-height:1.6}#lhp-auth-gate .lhp-auth-screen[hidden]{display:none!important}#lhp-login-form,#lhp-signup-form{display:grid;gap:14px;margin-top:18px}#lhp-auth-gate form label{display:grid;gap:6px;font-size:13px;font-weight:700}#lhp-auth-gate form input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #dce6df;border-radius:10px;font:inherit}.lhp-password-wrap{display:flex;gap:7px}.lhp-password-wrap input{min-width:0;flex:1}.lhp-password-wrap button{border:1px solid #dce6df;background:#f6faf7;border-radius:9px;padding:0 12px;color:#24765d;cursor:pointer}.lhp-remember{display:flex!important;grid-template-columns:18px 1fr;align-items:center;gap:8px!important;font-weight:400!important}.lhp-remember input{width:16px!important;height:16px;padding:0}#lhp-auth-gate form input:focus{outline:2px solid #cde6d9;border-color:#24765d}.lhp-auth-primary{width:100%;border:0;border-radius:10px;padding:12px;font-weight:700;cursor:pointer;background:#24765d;color:white}.lhp-auth-primary:disabled{opacity:.6;cursor:wait}.lhp-auth-links{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}.lhp-auth-link{margin-top:12px;background:none;border:0;color:#24765d;cursor:pointer;font-size:13px;padding:4px 0}.lhp-auth-link:disabled{opacity:.6}#lhp-auth-message{min-height:22px;color:#9b4b38;font-size:12px;line-height:1.6;margin:12px 0}#lhp-auth-gate small{display:block}#lhp-user-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}#lhp-user-actions button{border:1px solid #dce6df;background:#fff;border-radius:9px;padding:7px 10px;color:#24765d;font-size:12px;cursor:pointer}#lhp-admin-modal,#lhp-login-history-modal{position:fixed;inset:0;z-index:9999;background:rgba(18,35,27,.55);display:none;place-items:center;padding:18px}#lhp-admin-modal.open,#lhp-login-history-modal.open{display:grid}#lhp-admin-modal .panel,#lhp-login-history-modal .panel{background:#fff;width:min(100%,980px);max-height:90vh;overflow:auto;border-radius:16px;padding:20px;color:#20342b}#lhp-admin-modal table,#lhp-login-history-modal table{width:100%;border-collapse:collapse;font-size:12px}#lhp-admin-modal th,#lhp-admin-modal td,#lhp-login-history-modal th,#lhp-login-history-modal td{padding:9px;border-bottom:1px solid #e5ece7;text-align:left;vertical-align:middle}#lhp-admin-modal input{width:74px;padding:6px;border:1px solid #dce6df;border-radius:7px}#lhp-admin-modal button,#lhp-login-history-modal button{cursor:pointer}#lhp-admin-modal .admin-actions,#lhp-login-history-modal .admin-actions{display:flex;gap:8px;justify-content:flex-end;margin-bottom:12px}#lhp-admin-modal .admin-note,#lhp-login-history-modal .admin-note{color:#718078;font-size:12px}';
    document.head.appendChild(style);
    document.body.appendChild(gate);
  }
  function message(text, ok=false) {
    const node = $('#lhp-auth-message');
    if (node) { node.textContent = text; node.style.color = ok ? '#24765d' : '#9b4b38'; }
  }
  function loadScript(src) {
    return new Promise((resolve,reject) => {
      const script=document.createElement('script'); script.src=src; script.async=true;
      script.onload=resolve; script.onerror=()=>reject(new Error('โหลดไลบรารีล็อกอินไม่สำเร็จ'));
      document.head.appendChild(script);
    });
  }
  function withTimeout(promise,ms,label) {
    let timer;
    return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(label+' ใช้เวลานานเกินกำหนด กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่')),ms);})]).finally(()=>clearTimeout(timer));
  }
  async function setUser(user) {
    if (user && currentUser?.id===user.id && profile) {
      const gate=$('#lhp-auth-gate'); if(gate) gate.remove();
      const shell=$('.app-shell'); if(shell) shell.style.display='';
      addUserActions(); resolveUser(currentUser); resolveReady({client,user:currentUser,profile}); return;
    }
    currentUser = user || null;
    profile = null;
    if (currentUser) {
      const {data,error}=await withTimeout(client.from('profiles').select('email,display_name,role,account_status').eq('id',currentUser.id).maybeSingle(),10000,'การโหลดโปรไฟล์');
      if (error) throw error;
      profile=data;
      if (!profile || profile.account_status !== 'active') {
        await client.auth.signOut();
        currentUser=null; profile=null;
        message('บัญชีนี้ยังไม่พร้อมใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
        return;
      }
      const gate=$('#lhp-auth-gate'); if(gate) gate.remove();
      const shell=$('.app-shell'); if(shell) shell.style.display='';
      addUserActions();
      resolveUser(currentUser);
      resolveReady({client,user:currentUser,profile});
      return;
    }
    const shell=$('.app-shell'); if(shell) shell.style.display='none';
    styleAndGate();
    // Keep the user-ready promise pending until a real authenticated user exists.
    // Resolving it with null here permanently poisons later login/data-load flows.
  }
  async function recordLoginEvent(eventType) {
    if (!currentUser) return;
    const {error}=await client.from('user_login_history').insert({
      user_id:currentUser.id,event_type:eventType,
      user_agent:String(navigator.userAgent||'').slice(0,500)
    });
    if(error) console.warn('บันทึกประวัติการเข้าสู่ระบบไม่สำเร็จ',error.message);
  }
  function addUserActions() {
    let wrap=$('#lhp-user-actions');
    if(!wrap){wrap=document.createElement('div');wrap.id='lhp-user-actions';$('.top-actions')?.appendChild(wrap);}
    const label=profile?.display_name||currentUser.email;
    const safeLabel=String(label).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
    wrap.innerHTML='<span class="lhp-user-label">'+safeLabel+'</span><button type="button" id="lhp-account-open">บัญชีของฉัน</button><button type="button" id="lhp-login-history-open">ประวัติการเข้าสู่ระบบ</button>'+(profile?.role==='admin'?'<button type="button" id="lhp-admin-open">จัดการสมาชิก</button>':'')+'<button type="button" id="lhp-logout">ออกจากระบบ</button>';
    $('#lhp-logout')?.addEventListener('click',async()=>{await recordLoginEvent('sign_out');await client.auth.signOut();location.reload();});
    $('#lhp-account-open')?.addEventListener('click',()=>window.dispatchEvent(new CustomEvent('lhp:open-account')));
    $('#lhp-login-history-open')?.addEventListener('click',openLoginHistory);
    $('#lhp-admin-open')?.addEventListener('click',openAdmin);
    document.addEventListener('click',event=>{const button=event.target.closest('[data-open-admin]');if(button){event.preventDefault();openAdmin();}});
  }
  async function signup(email,password,displayName) {
    const {data,error}=await client.auth.signUp({email,password,options:{emailRedirectTo:location.origin,data:{display_name:displayName}}});
    if(error) throw error;
    if(data.session) { await setUser(data.user); location.reload(); }
    else showConfirmationScreen(email,'สร้างบัญชีแล้ว กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ',true);
  }
  async function resendConfirmation(email) {
    if(!email) throw new Error('ไม่พบอีเมล กรุณากลับไปกรอกอีเมลอีกครั้ง');
    const {error}=await client.auth.resend({type:'signup',email,options:{emailRedirectTo:location.origin}});
    if(error) {
      if(error.code==='over_email_send_rate_limit'||/rate limit|after \d+ seconds/i.test(error.message||'')) {
        throw new Error('ระบบจำกัดการส่งอีเมลชั่วคราว กรุณารอสักครู่แล้วลองใหม่อีกครั้ง');
      }
      throw error;
    }
    showConfirmationScreen(email,'ส่งลิงก์ยืนยันฉบับใหม่แล้ว กรุณาเปิดอีเมลฉบับล่าสุด',true);
  }
  function showAuthScreen(name) {
    ['login','signup','confirm'].forEach(key=>{
      const node=$('#lhp-'+key+'-screen');
      if(node) node.hidden=key!==name;
    });
    const msg=$('#lhp-auth-message');
    if(msg) msg.textContent='';
  }
  function showConfirmationScreen(email,text,ok=false) {
    pendingConfirmationEmail=String(email||pendingConfirmationEmail||'').trim().toLowerCase();
    showAuthScreen('confirm');
    const target=$('#lhp-confirm-email');
    if(target) target.textContent=pendingConfirmationEmail;
    message(text,ok);
  }
  async function login(email,password) {
    const {data,error}=await withTimeout(client.auth.signInWithPassword({email,password}),15000,'การตรวจสอบอีเมลและรหัสผ่าน');
    if(error) throw error;
    await setUser(data.user);
    recordLoginEvent('sign_in').catch(error=>console.warn('บันทึกประวัติการเข้าสู่ระบบไม่สำเร็จ',error?.message||'unknown'));
    // Reinitialize the app against the newly authenticated user. This also
    // prevents a previously resolved userReady promise from retaining an old UID.
    location.reload();
  }
  async function forgot(email) {
    if(!email) throw new Error('กรุณากรอกอีเมลก่อน');
    const {error}=await withTimeout(client.auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/'}),15000,'การส่งอีเมลตั้งรหัสผ่าน');
    if(error) throw error;
    message('ส่งลิงก์ตั้งรหัสผ่านไปยังอีเมลแล้ว หากไม่พบให้ตรวจสอบจดหมายขยะ',true);
  }
  function showRecoveryForm() {
    const gate=$('#lhp-auth-gate');if(!gate)return;
    gate.innerHTML='<section class="lhp-auth-card"><div class="lhp-auth-brand">LHP</div><h1>ตั้งรหัสผ่านใหม่</h1><p class="lhp-auth-muted">กำหนดรหัสผ่านใหม่สำหรับบัญชีของคุณ</p><form id="lhp-recovery-form"><label>รหัสผ่านใหม่<input name="password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><label>ยืนยันรหัสผ่านใหม่<input name="confirm" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><button class="lhp-auth-primary" type="submit">บันทึกรหัสผ่านใหม่</button></form><p id="lhp-auth-message" role="status" aria-live="polite"></p></section>';
    $('#lhp-recovery-form').addEventListener('submit',async event=>{
      event.preventDefault();const form=new FormData(event.currentTarget),password=String(form.get('password')||''),confirmPassword=String(form.get('confirm')||'');
      if(password.length<8){message('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร');return;}
      if(password!==confirmPassword){message('รหัสผ่านทั้งสองช่องไม่ตรงกัน');return;}
      const button=event.currentTarget.querySelector('button');button.disabled=true;message('กำลังบันทึกรหัสผ่าน…',true);
      try {
        const {error}=await withTimeout(client.auth.updateUser({password}),15000,'การเปลี่ยนรหัสผ่าน');
        if(error)throw error;
        message('เปลี่ยนรหัสผ่านสำเร็จ กำลังกลับไปหน้าเข้าสู่ระบบ',true);
        await client.auth.signOut();
        history.replaceState(null,'',location.pathname+location.search);
        location.reload();
      } catch(error) {
        message(error.message||'เปลี่ยนรหัสผ่านไม่สำเร็จ กรุณาเปิดลิงก์จากอีเมลฉบับล่าสุดอีกครั้ง');
        button.disabled=false;
      }
    });
  }
  function bindAuthForm() {
    $('#lhp-login-form')?.addEventListener('submit',async e=>{
      e.preventDefault();
      const form=new FormData(e.currentTarget);
      const email=String(form.get('email')||'').trim().toLowerCase();
      const password=String(form.get('password')||'');
      const button=$('#lhp-login');
      button.disabled=true;message('กำลังเข้าสู่ระบบ…',true);
      try { await login(email,password); }
      catch(error) {
        const msg=String(error.message||'');
        if(error.code==='email_not_confirmed'||/email not confirmed/i.test(msg)) {
          showConfirmationScreen(email,'อีเมลนี้ยังไม่ได้รับการยืนยัน กรุณาส่งลิงก์ยืนยันใหม่',false);
        } else message(msg||'เข้าสู่ระบบไม่สำเร็จ');
      } finally {button.disabled=false;}
    });
    $('#lhp-signup-form')?.addEventListener('submit',async e=>{
      e.preventDefault();
      const form=new FormData(e.currentTarget);
      const email=String(form.get('email')||'').trim().toLowerCase();
      const password=String(form.get('password')||'');
      const displayName=String(form.get('display_name')||'').trim();
      if(!displayName||!email||password.length<8){message('กรุณากรอกชื่อ อีเมล และรหัสผ่านอย่างน้อย 8 ตัวอักษร');return;}
      const button=$('#lhp-signup');button.disabled=true;message('กำลังสร้างบัญชี…',true);
      try {await signup(email,password,displayName);}
      catch(error){message(error.message||'สร้างบัญชีไม่สำเร็จ');}
      finally{button.disabled=false;}
    });
    document.querySelectorAll('[data-toggle-password]').forEach(button=>button.addEventListener('click',()=>{
      const field=$('#'+button.dataset.togglePassword),show=field.type==='password';
      field.type=show?'text':'password';button.textContent=show?'ซ่อน':'แสดง';
      button.setAttribute('aria-pressed',String(show));
    }));
    $('#lhp-show-signup')?.addEventListener('click',()=>showAuthScreen('signup'));
    $('#lhp-show-login')?.addEventListener('click',()=>showAuthScreen('login'));
    $('#lhp-back-login')?.addEventListener('click',()=>showAuthScreen('login'));
    $('#lhp-forgot')?.addEventListener('click',async()=>{
      const email=String(new FormData($('#lhp-login-form')).get('email')||'').trim().toLowerCase();
      try{await forgot(email);}catch(error){message(error.message||'ส่งลิงก์ไม่สำเร็จ');}
    });
    $('#lhp-resend-confirm')?.addEventListener('click',async()=>{
      const button=$('#lhp-resend-confirm');button.disabled=true;
      try{await resendConfirmation(pendingConfirmationEmail); }
      catch(error){message(error.message||'ส่งลิงก์ยืนยันไม่สำเร็จ');}
      finally{button.disabled=false;}
    });
  }
  async function openLoginHistory() {
    let modal=$('#lhp-login-history-modal');
    if(!modal){
      modal=document.createElement('div');modal.id='lhp-admin-modal';modal.innerHTML='<section class="panel"><div class="admin-actions"><button id="lhp-history-refresh">รีเฟรช</button><button id="lhp-history-close">ปิด</button></div><h2>ประวัติการเข้าสู่ระบบ</h2><p class="admin-note">แสดงรายการเข้าสู่ระบบและออกจากระบบล่าสุดของบัญชีนี้ โดยไม่เก็บรหัสผ่าน</p><div id="lhp-history-content">กำลังโหลด…</div></section>';
      modal.id='lhp-login-history-modal';document.body.appendChild(modal);
      $('#lhp-history-close').addEventListener('click',()=>modal.classList.remove('open'));
      $('#lhp-history-refresh').addEventListener('click',renderLoginHistory);
      modal.addEventListener('click',e=>{if(e.target===modal)modal.classList.remove('open');});
    }
    modal.classList.add('open');await renderLoginHistory();
  }
  async function renderLoginHistory() {
    const target=$('#lhp-history-content');if(!target)return;
    target.textContent='กำลังโหลดประวัติ…';
    const {data,error}=await client.from('user_login_history').select('event_type,user_agent,created_at').eq('user_id',currentUser.id).order('created_at',{ascending:false}).limit(30);
    if(error){target.textContent='โหลดประวัติไม่สำเร็จ: '+error.message;return;}
    if(!data?.length){target.textContent='ยังไม่มีประวัติการเข้าสู่ระบบ';return;}
    const escape=value=>String(value||'').replace(/[&<>"]/g,'');
    target.innerHTML='<div style="overflow:auto"><table><thead><tr><th>กิจกรรม</th><th>วันและเวลา</th><th>อุปกรณ์/เบราว์เซอร์</th></tr></thead><tbody>'+data.map(item=>'<tr><td>'+ (item.event_type==='sign_in'?'เข้าสู่ระบบ':'ออกจากระบบ')+'</td><td>'+new Date(item.created_at).toLocaleString('th-TH',{dateStyle:'medium',timeStyle:'short'})+'</td><td>'+escape(item.user_agent||'ไม่ทราบ')+'</td></tr>').join('')+'</tbody></table></div>';
  }
  async function openAdmin() {
    if(profile?.role!=='admin') return;
    let modal=$('#lhp-admin-modal');
    if(!modal){modal=document.createElement('div');modal.id='lhp-admin-modal';modal.innerHTML='<section class="panel"><div class="admin-actions"><button id="lhp-admin-refresh">รีเฟรช</button><button id="lhp-admin-close">ปิด</button></div><h2>จัดการสมาชิกและโควต้า Gemini</h2><p class="admin-note">กำหนดจำนวนคำขอสูงสุดต่อวันและต่อเดือนให้สมาชิกแต่ละบัญชี การตั้งค่า 0 หมายถึงไม่อนุญาตให้ใช้</p><div id="lhp-admin-content">กำลังโหลด…</div></section>';document.body.appendChild(modal);
      $('#lhp-admin-close').addEventListener('click',()=>modal.classList.remove('open'));
      $('#lhp-admin-refresh').addEventListener('click',renderAdmin);
      modal.addEventListener('click',e=>{if(e.target===modal)modal.classList.remove('open');});
    }
    modal.classList.add('open'); await renderAdmin();
  }
  async function renderAdmin() {
    const target=$('#lhp-admin-content'); if(!target)return;
    target.textContent='กำลังโหลดข้อมูลสมาชิก…';
    const {data,error}=await client.rpc('admin_list_users');
    if(error){target.textContent='โหลดข้อมูลไม่สำเร็จ: '+error.message;return;}
    target.innerHTML='<div style="overflow:auto"><table><thead><tr><th>สมาชิก</th><th>สิทธิ์/สถานะ</th><th>ใช้วันนี้</th><th>ใช้เดือนนี้</th><th>โควต้ารายวัน</th><th>โควต้ารายเดือน</th><th>เปิดใช้</th><th>บันทึก</th></tr></thead><tbody>'+data.map(u=>'<tr data-user="'+u.user_id+'"><td>'+String(u.email||'').replace(/[&<>"]/g,'')+'</td><td>'+u.role+' / '+u.account_status+'</td><td>'+u.daily_used+'</td><td>'+u.monthly_used+'</td><td><input type="number" min="0" max="100000" data-daily value="'+u.daily_limit+'"></td><td><input type="number" min="0" max="1000000" data-monthly value="'+u.monthly_limit+'"></td><td><input type="checkbox" data-enabled '+(u.enabled?'checked':'')+'></td><td><button data-save-quota>บันทึกโควต้า</button>'+(u.user_id!==currentUser.id?'<button data-toggle-status="'+(u.account_status==='active'?'suspended':'active')+'">'+(u.account_status==='active'?'ระงับ':'เปิดใช้งาน')+'</button>':'')+'</td></tr>').join('')+'</tbody></table></div><p class="admin-note" id="lhp-admin-status"></p>';
    target.querySelectorAll('[data-save-quota]').forEach(button=>button.addEventListener('click',async()=>{
      const row=button.closest('tr'),daily=Number(row.querySelector('[data-daily]').value),monthly=Number(row.querySelector('[data-monthly]').value),enabled=row.querySelector('[data-enabled]').checked;
      if(!Number.isInteger(daily)||!Number.isInteger(monthly)||daily<0||monthly<0){$('#lhp-admin-status').textContent='โควต้าต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป';return;}
      button.disabled=true;
      const {error}=await client.rpc('admin_set_user_quota',{p_user_id:row.dataset.user,p_daily_limit:daily,p_monthly_limit:monthly,p_enabled:enabled});
      $('#lhp-admin-status').textContent=error?'บันทึกไม่สำเร็จ: '+error.message:'บันทึกโควต้าสำเร็จ';
      button.disabled=false; if(!error)await renderAdmin();
    }));
    target.querySelectorAll('[data-toggle-status]').forEach(button=>button.addEventListener('click',async()=>{
      const row=button.closest('tr');button.disabled=true;
      const {error}=await client.rpc('admin_set_user_status',{p_user_id:row.dataset.user,p_status:button.dataset.toggleStatus});
      $('#lhp-admin-status').textContent=error?'เปลี่ยนสถานะไม่สำเร็จ: '+error.message:'เปลี่ยนสถานะสมาชิกแล้ว';
      if(!error)await renderAdmin();else button.disabled=false;
    }));
  }

  async function initialize() {
    styleAndGate();
    try {
      const response=await withTimeout(fetch(CONFIG_URL,{cache:'no-store'}),10000,'การเชื่อมต่อค่าตั้งค่าระบบ');
      const config=await response.json();
      if(!response.ok||!config.url||!config.publishableKey)throw new Error(config.error||'ยังไม่ได้ตั้งค่า Supabase ในระบบ');
      await withTimeout(loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.0/dist/umd/supabase.js'),12000,'การโหลดระบบล็อกอิน');
      // Explicitly pin the browser session to the same project-scoped localStorage key on every visit.
      // This is the Supabase v2 default key, retained so existing sessions are not discarded.
      // Never store raw passwords; only Supabase-managed session tokens are persisted.
      const projectRef=new URL(config.url).hostname.split('.')[0];
      const authStorageKey='sb-'+projectRef+'-auth-token';
      let authStorage;
      try {
        authStorage=window.localStorage;
        const probe=authStorageKey+'-availability-check';
        authStorage.setItem(probe,'1');
        if(authStorage.getItem(probe)!=='1')throw new Error('localStorage อ่านกลับไม่ได้');
        authStorage.removeItem(probe);
      } catch(storageError) {
        throw new Error('เบราว์เซอร์ไม่อนุญาตให้จดจำการเข้าสู่ระบบ กรุณาเปิดใช้งานการจัดเก็บข้อมูลเว็บไซต์และอย่าใช้โหมดไม่ระบุตัวตน');
      }
      // An expired/invalid email link can leave an error fragment in the URL.
      // Do not let Supabase treat that error fragment as a new auth callback:
      // keep any already-persisted valid session so the user's existing data can load.
      const callbackHashParams=new URLSearchParams(location.hash.slice(1));
      const callbackQueryParams=new URLSearchParams(location.search);
      const callbackError=callbackHashParams.get('error_description')||callbackHashParams.get('error')||callbackQueryParams.get('error_description')||callbackQueryParams.get('error');
      const callbackErrorCode=callbackHashParams.get('error_code')||callbackQueryParams.get('error_code');
      if(callbackError||callbackErrorCode) history.replaceState(null,'',location.pathname+location.search.replace(/([?&])(?:error|error_description|error_code|sb)=[^&]*/g,'$1').replace(/[?&]$/,''));
      client=window.supabase.createClient(config.url,config.publishableKey,{auth:{
        persistSession:true,autoRefreshToken:true,detectSessionInUrl:!callbackError&&!callbackErrorCode,
        storage:authStorage,storageKey:authStorageKey
      }});
      // Subscribe before getSession(): Supabase may emit PASSWORD_RECOVERY while
      // processing the callback URL, so registering afterward can miss the event.
      client.auth.onAuthStateChange((event,session)=>{
        if(event==='PASSWORD_RECOVERY'){
          passwordRecoveryPending=true;
          showRecoveryForm();
        }
        if(event==='SIGNED_OUT'){currentUser=null;profile=null;}
      });
      bindAuthForm();
      const {data,error}=await withTimeout(client.auth.getSession(),10000,'การตรวจสอบเซสชัน');
      if(error)throw error;
      const recoveryFlow=callbackHashParams.get('type')==='recovery'||callbackQueryParams.get('type')==='recovery'||passwordRecoveryPending;
      if(recoveryFlow) showRecoveryForm();
      else if(data.session)await setUser(data.session.user);
      else {
        await setUser(null);
        if(callbackError||callbackErrorCode) message('ลิงก์อีเมลหมดอายุหรือไม่ถูกต้อง แต่ข้อมูลบัญชีเดิมยังอยู่ กรุณาเข้าสู่ระบบด้วยรหัสผ่าน หรือขอลิงก์ใหม่');
      }
      resolveReady({client,user:currentUser,profile});
    } catch(error) {
      styleAndGate(); message(error.message||'เริ่มระบบสมาชิกไม่สำเร็จ');
      resolveReady({error});
    }
  }

  function originalStorage() { return window.LHPStorage; }
  async function loadCloudData(key) {
    await ready;
    const user=currentUser||await withTimeout(userReady,15000,'การรอข้อมูลบัญชีผู้ใช้');
    if(!user?.id)throw new Error('ไม่พบเซสชันผู้ใช้ กรุณาเข้าสู่ระบบใหม่');
    const {data,error}=await withTimeout(client.from('user_app_data').select('data,schema_version').eq('user_id',user.id).maybeSingle(),15000,'การโหลดข้อมูลบัญชี');
    if(error)throw error;
    if(data?.data)return {data:data.data,source:'supabase',migrated:false};
    // Recover only a browser backup explicitly scoped to this same user ID.
    // Never borrow another account's data or overwrite an existing cloud record.
    let userBackup=null;
    try { userBackup=JSON.parse(localStorage.getItem('lhp_backup_user_'+user.id)||'null'); } catch {}
    if(userBackup?.version===2) {
      if(confirm('พบข้อมูลสำรองของบัญชีนี้ในอุปกรณ์ ต้องการกู้คืนข้อมูลสำรองขึ้นคลาวด์หรือไม่?')) {
        const {error:restoreError}=await withTimeout(client.from('user_app_data').upsert({user_id:user.id,data:userBackup,schema_version:2,updated_at:new Date().toISOString()},{onConflict:'user_id'}),15000,'การกู้คืนข้อมูลสำรอง');
        if(restoreError)throw restoreError;
        return {data:userBackup,source:'local-backup',migrated:true};
      }
    }
    let local=null;
    try {
      local=await withTimeout(originalStorage().load(key),8000,'การตรวจสอบข้อมูลสำรองในอุปกรณ์');
    } catch(storageError) {
      // IndexedDB can remain pending in a blocked browser tab. Fall back to the
      // synchronous legacy localStorage copy rather than freezing the whole app.
      try {
        const raw=localStorage.getItem(key);
        const legacy=raw?JSON.parse(raw):null;
        if(legacy?.version===2)local={data:legacy,source:'localstorage',warning:storageError.message};
      } catch {}
      console.warn('ตรวจสอบ IndexedDB ไม่สำเร็จ ใช้การตรวจสอบสำรองแทน',storageError?.message||storageError);
    }
    let initial=local?.data||null;
    if(initial && confirm('พบข้อมูลเดิมในอุปกรณ์นี้ ต้องการนำเข้าข้อมูลเดิมเข้าบัญชีนี้หรือไม่? ต้นฉบับในอุปกรณ์จะไม่ถูกลบ')) {
      const {error:saveError}=await client.from('user_app_data').upsert({user_id:user.id,data:initial,schema_version:2,updated_at:new Date().toISOString()},{onConflict:'user_id'});
      if(saveError)throw saveError;
      return {data:initial,source:'supabase',migrated:true};
    }
    return {data:null,source:'supabase',migrated:false,empty:true};
  }
  async function saveCloudData(snapshot) {
    await ready;
    const user=currentUser||await withTimeout(userReady,15000,'การรอข้อมูลบัญชีผู้ใช้');
    if(!user?.id)throw new Error('ไม่พบผู้ใช้ที่เข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่');
    const {data:saved,error}=await withTimeout(client.from('user_app_data')
      .upsert({user_id:user.id,data:snapshot,schema_version:2,updated_at:new Date().toISOString()},{onConflict:'user_id'})
      .select('user_id,updated_at').single(),15000,'การบันทึกข้อมูลบัญชี');
    if(error)throw error;
    if(!saved?.user_id||saved.user_id!==user.id)throw new Error('ฐานข้อมูลไม่ได้ยืนยันการบันทึกข้อมูลของบัญชีนี้');
    try { localStorage.setItem('lhp_backup_user_'+user.id,JSON.stringify(snapshot)); } catch {}
    return {source:'supabase',fallback:false,verified:true,updatedAt:saved.updated_at};
  }

  const authApi={
    ready,
    waitForUser:()=>userReady,
    getClient:()=>client,
    getUser:()=>currentUser,
    getProfile:()=>profile,
    loadData:loadCloudData,
    saveData:saveCloudData,
    getLoginHistory:async(limit=10)=>{const {data,error}=await client.from('user_login_history').select('event_type,user_agent,created_at').eq('user_id',currentUser.id).order('created_at',{ascending:false}).limit(Math.min(Math.max(Number(limit)||10,1),50));if(error)throw error;return data||[];},
    updateDisplayName:async(name)=>{const value=String(name||'').trim();if(value.length<2||value.length>60)throw new Error('ชื่อต้องมีความยาว 2–60 ตัวอักษร');const {data,error}=await client.from('profiles').update({display_name:value}).eq('id',currentUser.id).select('email,display_name,role,account_status').single();if(error)throw error;profile=data;addUserActions();return profile;},
    changePassword:async(currentPassword,newPassword)=>{if(!currentPassword||String(newPassword||'').length<8)throw new Error('กรุณากรอกรหัสผ่านปัจจุบันและรหัสผ่านใหม่อย่างน้อย 8 ตัวอักษร');const {error:verifyError}=await client.auth.signInWithPassword({email:currentUser.email,password:currentPassword});if(verifyError)throw new Error('รหัสผ่านปัจจุบันไม่ถูกต้อง');const {error}=await client.auth.updateUser({password:newPassword});if(error)throw error;return true;},
    signOut:async()=>client?.auth.signOut()
  };
  window.LHPAuth=authApi;
  initialize();
})();