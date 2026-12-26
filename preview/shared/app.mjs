import {url, publishableKey} from './config.mjs';
import {methods,sources,safeLink,normalizeCriterion} from './criterion.mjs';
const main=document.querySelector('#app'), nav=document.querySelector('#nav'), toast=document.querySelector('#toast');
const categories=['Политика','Спорт','Технологии','Финансы','Развлечения','Другое'];
const supabase=globalThis.supabase.createClient(url,publishableKey,{auth:{flowType:"pkce",persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
let user=null,coins=null,moderator=false,filter='Все',epoch=0,busy=false,signup=false,toastTimer;
const E=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=x=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',year:'numeric'}).format(new Date(x));
const route=()=>location.hash.slice(1)||'/';
const safeId=x=>encodeURIComponent(x);
const back='<a class="back" href="#/">‹ Все споры</a>';
const errorBox='<p id="error" role="alert"></p>';
const errorText=e=>({AUTH_REQUIRED:'Войдите в аккаунт.',INVALID_SIDE:'Выберите сторону.',DISPUTE_NOT_FOUND:'Спор не найден.',DISPUTE_CLOSED:'Голосование закрыто.',ALREADY_VOTED:'Вы уже проголосовали.',INSUFFICIENT_COINS:'Недостаточно виртуальных монет.',CRITERION_REQUIRED:'Обновите страницу и укажите критерий победы.',MODERATOR_REQUIRED:'Решение доступно только назначенному модератору.',MODERATOR_CONFLICT:'Модератор не может разрешить собственный спор или спор, в котором голосовал.',ALREADY_SETTLED:'Итог уже зафиксирован.',SETTLEMENT_TOO_EARLY:'Дождитесь окончания голосования.',INVALID_OUTCOME:'Выберите итог.',EXPLANATION_REQUIRED:'Опишите обоснование (10–1000 символов).',INVALID_EVIDENCE:'Укажите корректную ссылку HTTP(S).',EVIDENCE_REQUIRED:'Для подтверждения результата нужна ссылка на доказательство.',LEGACY_CANCEL_ONLY:'Старый спор без критерия можно только отменить с возвратом монет.'}[e?.message]??(e?.code==='23514'?'Проверьте критерий победы и выбранный способ определения результата.':e?.code==='invalid_credentials'?'Проверьте почту и пароль.':e?.code==='email_not_confirmed'?'Подтвердите почту перед входом.':'Не удалось выполнить действие. Проверьте подключение и повторите.'));
const must=r=>{if(r.error)throw r.error;return r.data};
const say=s=>{clearTimeout(toastTimer);toast.textContent=s;toastTimer=setTimeout(()=>toast.textContent='',4000)};
const report=e=>{const el=document.querySelector('#error');if(el)el.textContent=errorText(e);else say(errorText(e))};
const go=x=>{if(location.hash==='#'+x)refresh();else location.hash=x};
function drawNav(){
 nav.innerHTML=user?'<span class="chip" aria-label="Виртуальные монеты">'+(coins===null?'Баланс недоступен':E(coins)+' монет')+'</span><button id="leave">Выйти</button>':'<button id="show-login">Войти</button>';
}
function meta(d){return '<div class="split meta"><span class="chip">'+E(d.category)+'</span><small>'+(d.outcome==='cancelled'?'Отменён':d.outcome?'Итог подтверждён':(new Date(d.closes_at)>new Date())?'До '+fmt(d.closes_at):'Голосование закрыто · ждём итог')+'</small></div>'}
function bar(d){const y=Number(d.yes_count),n=Number(d.no_count),total=y+n,pct=total?Math.round(y/total*100):null;return '<div class="meter-area"><div class="count"><span>'+(pct===null?'Пока нет голосов':'Да · '+pct+'%')+'</span><span>'+(pct===null?'':'Нет · '+(100-pct)+'%')+'</span></div><div class="meter '+(pct===null?'empty':'')+'" aria-hidden="true"><i style="width:'+(pct??0)+'%"></i></div></div>'}
function agreement(d, compact=false){
 if(!d.victory_criterion||!Object.hasOwn(methods,d.resolution_method))return '<div class="agreement legacy">Критерий не задан · старый спор</div>';
 const title=methods[d.resolution_method], link=safeLink(d.resolution_url);
 let detail=d.resolution_method==='source'?E(d.resolution_source):d.resolution_method==='link'?(compact?'Ссылка':link?'<a class="source-link" href="'+E(link)+'" target="_blank" rel="noopener noreferrer">'+E(link)+'</a>':'Некорректная ссылка'):'Участники договариваются по этому критерию.';
 return '<div class="agreement'+(compact?' compact':'')+'">'+(compact?'<small>'+E(title)+'</small>':'<h2>Критерий победы</h2><p class="note">'+E(title)+' · '+detail+'</p>')+'<p>'+E(d.victory_criterion)+'</p>'+(compact?'':'<p class="note">Правило зафиксировано при создании спора и не меняется.</p>')+'</div>';
}
function card(d){return '<a class="card" href="#/d/'+safeId(d.id)+'">'+meta(d)+'<h2>'+E(d.question)+'</h2>'+agreement(d,true)+bar(d)+'<div class="foot"><span>Голосов: '+(Number(d.yes_count)+Number(d.no_count))+'</span><span>'+E(d.author?.username??'Участник')+'</span></div></a>'}
const notice='<p class="note">100 бесплатных виртуальных монет на первой активности каждой недели (понедельник, UTC). Остаток сохраняется; денежной ценности нет.</p>';
function auth(){
 return '<section class="page"><div class="box"><span class="kicker">Spore / общий тест</span><h1>'+(signup?'Создать тестовый аккаунт':'Войти в тестовую ленту')+'</h1><p class="desc">Отдельный проект Supabase. Используйте свой тестовый аккаунт; здесь нет реальных платежей. Если после подтверждения почты открылся localhost, вернитесь сюда и войдите обычным способом.</p><form id="auth">'+(signup?'<label>Имя в обсуждениях<input name="name" autocomplete="nickname" minlength="2" maxlength="24" required></label>':'')+'<label>Почта<input type="email" name="email" autocomplete="email" required></label><label>Пароль<input type="password" name="password" autocomplete="'+(signup?'new-password':'current-password')+'" minlength="8" required></label>'+errorBox+'<button class="primary">'+(signup?'Зарегистрироваться':'Войти')+'</button></form><p><button id="toggle-auth">'+(signup?'Уже есть аккаунт':'Создать тестовый аккаунт')+'</button></p>'+notice+'</div></section>';
}
function feed(list){
 return '<section class="hero"><span class="kicker">Spore / общая тестовая лента</span><h1>Есть два мнения.</h1><p class="desc">Создайте общий спор, выберите сторону и объясните свой прогноз.</p>'+notice+'<div class="hero-actions"><a class="button primary" href="#/new">Создать спор</a><button id="reload">Обновить ленту</button><span class="tag">Только тест</span></div></section><section aria-label="Лента споров"><div class="filters" aria-label="Категории">'+['Все',...categories].map(c=>'<button data-filter="'+E(c)+'" aria-pressed="'+(c===filter)+'">'+E(c)+'</button>').join('')+'</div><div class="grid">'+(list.length?list.map(card).join(''):'<div class="box">Здесь пока нет споров. <a class="status" href="#/new">Создать первый</a></div>')+'</div></section>';
}
function create(){
 const d=new Date(Date.now()+7*86400000), local=new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
 return '<section class="page">'+back+'<span class="kicker">Новая дискуссия</span><h1>О чём поспорим?</h1><form id="create" class="box"><label>Вопрос с ответом «да» или «нет»<textarea name="question" minlength="10" maxlength="160" required></textarea></label><label>Категория<select name="category">'+categories.map(c=>'<option>'+E(c)+'</option>').join('')+'</select></label><fieldset class="criteria-fields"><legend>Критерий победы</legend><p class="note">О чём договорились заранее: что точно будет считаться ответом «Да», а что — «Нет»?</p><label>Правило определения победителя<textarea name="criterion" minlength="10" maxlength="800" required placeholder="Например: Да, если на официальном сайте турнира клуб указан победителем финала до даты закрытия. Иначе — Нет."></textarea></label><label>Как проверяем результат<select name="method" id="resolution-method" required><option value="">Выберите способ</option>'+Object.entries(methods).map(([v,label])=>'<option value="'+v+'">'+E(label)+'</option>').join('')+'</select></label><div id="method-source" hidden><label>Источник (название)<input name="source" disabled list="sources" maxlength="120" placeholder="Например, FIFA"></label><datalist id="sources">'+sources.map(x=>'<option value="'+E(x)+'"></option>').join('')+'</datalist><p class="note">Выберите предложенный источник или укажите свой точный источник.</p></div><div id="method-link" hidden><label>Ссылка на источник<input name="link" disabled type="url" maxlength="1000" placeholder="https://..."></label></div><p id="method-mutual" class="note" hidden>По понятиям: участники сами договариваются о результате, руководствуясь зафиксированным правилом. Автоматического судьи сейчас нет.</p><p class="note">После создания изменить правило нельзя.</p></fieldset><label>Закрытие голосования<input name="close" type="datetime-local" value="'+local+'" required></label><p class="note">Спор будет виден другим вошедшим участникам тестового проекта.</p>'+errorBox+'<button class="primary">Создать спор</button></form></section>';
}
const reasonText={manual_cancel:'Спор отменён модератором',no_votes:'Нет голосов',no_winners:'Нет голосов на победившей стороне',legacy:'Старый спор без согласованного критерия'};
function projected(d){
 if(d.outcome)return '';
 const yes=Number(d.yes_count),no=Number(d.no_count),pool=(yes+no)*50;
 const amount=n=>{if(!n)return 'Возврат участникам';let lo=Math.floor(pool/n),hi=Math.ceil(pool/n);return (lo===hi?lo:lo+'–'+hi)+' за голос'}
 return '<div class="agreement compact"><b>Общий банк: '+pool+' виртуальных монет</b><p>Если победит «Да»: '+amount(yes)+' · «Нет»: '+amount(no)+'</p><small>Предварительный расчёт по текущим голосам. Итог определяет независимый модератор, а не количество голосов.</small></div>';
}
function resolution(d,vote,credit,canModerate){
 if(d.outcome){
  const ev=safeLink(d.settlement_evidence_url),reason=reasonText[d.settlement_reason];
  let your=credit?'<p class="status">Начислено вам: '+Number(credit.credited)+' монет · Чистый результат: '+(Number(credit.credited)-Number(credit.stake)>=0?'+':'')+(Number(credit.credited)-Number(credit.stake))+' монет</p>':'<p class="note">Вы не участвовали в голосовании.</p>';
  return '<section class="box"><h2>'+(d.outcome==='cancelled'?'Спор отменён':'Итог подтверждён: '+(d.outcome==='yes'?'Да':'Нет'))+'</h2>'+(reason?'<p class="note">'+E(reason)+'</p>':'')+'<p class="result-text">'+E(d.settlement_explanation)+'</p>'+(ev?'<a class="source-link" href="'+E(ev)+'" target="_blank" rel="noopener noreferrer">Доказательство: '+E(ev)+'</a>':'')+'<p class="note">Распределено: '+Number(d.settlement_pool)+' виртуальных монет · '+fmt(d.settled_at)+'</p>'+your+'</section>';
 }
 if(new Date(d.closes_at)>new Date())return '';
 if(!canModerate)return '<section class="box"><h2>Голосование закрыто · ждём итог</h2><p class="note">Независимый модератор проверит заранее согласованный критерий. Большинство голосов не определяет победителя.</p></section>';
 if(vote||d.author_id===user.id)return '<section class="box"><h2>Голосование закрыто · ждём итог</h2><p class="note">Вы участвовали в этом споре; его должен разрешить другой модератор.</p></section>';
 const legacy=!d.victory_criterion;
 return '<section class="box"><h2>Решение модератора</h2><p class="note">Проверьте зафиксированный критерий. Решение окончательное; монеты распределятся автоматически. Голоса не определяют итог.</p>'+(legacy?'<p class="warn">Старый спор без критерия: только отмена с возвратом.</p>':'')+'<form id="settle"><label>Итог<select name="result" required><option value="">Выберите итог</option>'+(legacy?'':'<option value="yes">Да</option><option value="no">Нет</option>')+'<option value="cancelled">Отменить и вернуть монеты</option></select></label><label>Обоснование решения<textarea name="explanation" minlength="10" maxlength="1000" required placeholder="Как проверен критерий? Почему такой итог?"></textarea></label><label>Ссылка на доказательство<input name="evidence" type="url" maxlength="1000" placeholder="https://..."></label><p class="note">При выборе победителя по источнику или ссылке приложите доказательство. Если победителей нет, все участники получат свои монеты обратно.</p><label class="confirm"><input name="confirm" type="checkbox" required> Подтверждаю окончательное решение и распределение виртуальных монет</label><p id="settle-error" role="alert"></p><button class="primary">Зафиксировать итог</button></form></section>';
}
function details(d,vote,comments,credit,canModerate){
 const isOpen=!d.outcome&&new Date(d.closes_at)>new Date();
 let section=!isOpen?'<p class="closed">Голосование закрыто.</p>':vote?'<p class="status">Ваш голос: '+(vote.side==='yes'?'Да':'Нет')+'</p>':'<div class="vote"><button data-vote="yes">Да · 50 монет</button><button data-vote="no">Нет · 50 монет</button></div><p class="note">Один голос. Списание только бесплатных виртуальных монет. Без выигрышей и выплат.</p>';
 return '<section class="page">'+back+meta(d)+'<h1>'+E(d.question)+'</h1><p class="note">Автор: '+E(d.author?.username??'Участник')+'</p>'+agreement(d)+projected(d)+'<button id="reload">Обновить спор</button>'+errorBox+'<section class="box"><h2>Как думают участники</h2>'+bar(d)+'<p class="note">Голосов: '+(Number(d.yes_count)+Number(d.no_count))+'</p>'+section+'</section>'+resolution(d,vote,credit,canModerate)+'<section class="box"><h2>Обсуждение · '+comments.length+'</h2><form id="comment"><label>Ваш аргумент<textarea name="body" maxlength="400" required></textarea></label><button>Добавить комментарий</button></form>'+(comments.length?comments.map(c=>'<div class="comment"><b>'+E(c.author?.username??'Участник')+'</b> <small>'+fmt(c.created_at)+'</small><p>'+E(c.text)+'</p></div>').join(''):'<p class="note">Пока нет комментариев.</p>')+'</section></section>';
}
async function refresh(){
 const ticket=++epoch;
 try{
  const {data,error}=await supabase.auth.getUser();
  if(error&&error.name!=='AuthSessionMissingError')throw error;
  if(ticket!==epoch)return;
  user=data.user||null;coins=null;
  if(!user){drawNav();main.innerHTML=auth();return}
  coins=must(await supabase.rpc('claim_weekly_coins'));
  const mod=await supabase.rpc('is_moderator');moderator=!mod.error&&mod.data===true;
  if(ticket!==epoch)return;
  drawNav();
  let p=route(),html;
  if(p==='/new')html=create();
  else if(/^\/d\/[a-f0-9-]{36}$/i.test(p)){
   const id=p.slice(3);
   const [d,v,c]=await Promise.all([
     supabase.from('disputes').select('*, author:users(username)').eq('id',id).maybeSingle(),
     supabase.from('votes').select('side').eq('dispute_id',id).eq('user_id',user.id).maybeSingle(),
     supabase.from('comments').select('id,text,created_at,author:users(username)').eq('dispute_id',id).order('created_at',{ascending:false})
   ]);
   const item=must(d);let credit=null;if(item?.outcome){credit=must(await supabase.from('settlement_credits').select('stake,credited').eq('dispute_id',id).eq('user_id',user.id).maybeSingle())}html=item?details(item,must(v),must(c),credit,moderator):'<section class="page">'+back+'<h1>Спор не найден</h1></section>';
  } else {
    let q=supabase.from('disputes').select('*, author:users(username)').order('created_at',{ascending:false});
    if(filter!=='Все')q=q.eq('category',filter);
    html=feed(must(await q));
  }
  if(ticket===epoch)main.innerHTML=html;
 }catch(e){if(ticket===epoch){drawNav();main.innerHTML='<section class="page">'+back+'<h1>Не удалось загрузить тестовую ленту</h1><p role="alert">'+E(errorText(e))+'</p><button id="reload">Повторить</button></section>'}}
}
async function run(button,task){
 if(busy)return;busy=true;if(button)button.disabled=true;
 try{await task()}catch(e){report(e)}finally{busy=false;if(button)button.disabled=false}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.id==='toggle-auth'){signup=!signup;main.innerHTML=auth();return}
 if(b.id==='reload'||b.id==='show-login'){refresh();return}
 if(b.dataset.filter){filter=b.dataset.filter;refresh();return}
 if(b.id==='leave'){run(b,async()=>{must(await supabase.auth.signOut());go('/');await refresh()});return}
 if(b.dataset.vote)run(b,async()=>{must(await supabase.rpc('cast_vote',{p_dispute_id:route().slice(3),p_side:b.dataset.vote}));await refresh();say('Ваш голос учтён.')});
});
document.addEventListener('change',e=>{
 if(e.target.id!=='resolution-method')return;
 const method=e.target.value;
 for(const value of ['source','link','mutual']){
  const box=document.querySelector('#method-'+value);box.hidden=method!==value;
  const input=box.querySelector('input');if(input){input.required=method===value;input.disabled=method!==value}
 }
});
document.addEventListener('submit',e=>{
 e.preventDefault();const f=e.target,v=Object.fromEntries(new FormData(f)),b=f.querySelector('button');
 run(b,async()=>{
  if(f.id==='auth'){
    if(signup){
      const {session}=must(await supabase.auth.signUp({email:v.email,password:v.password,options:{data:{username:v.name.trim()},emailRedirectTo:location.origin+'/'}}));
      if(!session){signup=false;main.innerHTML=auth();say('Подтвердите почту и вернитесь сюда, чтобы войти.');return}
    }else must(await supabase.auth.signInWithPassword({email:v.email,password:v.password}));
    await refresh();say('Вы вошли.');return;
  }
  if(f.id==='create'){
    const date=new Date(v.close);if(!(date>new Date())||v.question.trim().length<10){document.querySelector('#error').textContent='Укажите вопрос и будущую дату.';return}
    let rule;try{rule=normalizeCriterion(v)}catch(err){document.querySelector('#error').textContent=err.message;return}
    must(await supabase.rpc('claim_weekly_coins'));
    const d=must(await supabase.from('disputes').insert({question:v.question.trim(),category:v.category,closes_at:date.toISOString(),...rule}).select('id').single());go('/d/'+d.id);say('Спор создан.');return;
  }
  if(f.id==='settle'){
    const evidence=v.evidence?.trim()?safeLink(v.evidence.trim()):null;
    const message=document.querySelector('#settle-error');
    if(v.evidence?.trim()&&!evidence){message.textContent='Укажите корректную ссылку HTTP(S).';return}
    const result=await supabase.rpc('settle_dispute',{p_dispute_id:route().slice(3),p_result:v.result,p_explanation:v.explanation.trim(),p_evidence_url:evidence});
    if(result.error){message.textContent=errorText(result.error);if(result.error.message==='ALREADY_SETTLED')await refresh();return}
    await refresh();say('Итог зафиксирован.');return;
  }
  if(f.id==='comment'){
    const body=v.body.trim();if(!body){document.querySelector('#error').textContent='Напишите комментарий.';return}
    must(await supabase.rpc('claim_weekly_coins'));
    must(await supabase.from('comments').insert({dispute_id:route().slice(3),text:body}));
    await refresh();say('Комментарий добавлен.');
  }
 });
});
window.addEventListener('hashchange',()=>{refresh();window.scrollTo(0,0)});
window.addEventListener('focus',()=>{if(user&&!busy&&route()!=='/new'&&!document.querySelector('#comment textarea')?.value)refresh()});
refresh();
