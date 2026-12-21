/* =================== المبيعات والمصروفات — يومي لكل فرع ===================
   المبيع: كل سجل = يوم + فرع (ورد / زهرة) + كاش + تحويلات. سجل واحد لكل فرع في اليوم.
   المصروفات هنا = مصروفات المحل اليدوية بس (جدول expenses) — الدفعات والأقساط والمرتبات في صفحة المصروفات الكاملة.
   صافي اليوم = المبيع − المصروفات. الخزينة (تحت) مبيتسجلش فيها حاجة: بتقرا من كل الأقسام. */

const BRANCHES = ['ورد', 'زهرة'];
const SC = v => Math.round(Number(v || 0) * 100);
const smoney = c => `<span class="m"><span class="num">${(c / 100).toLocaleString('en-US', {maximumFractionDigits:0})}</span> ج</span>`;
const CS_MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const CS_DAYS = ['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
let cashBranch = localStorage.getItem('mawredin_cash_branch') || 'all';
let cashMonth = null; // 'YYYY-MM'

function salesAll(){ return [...(store.eff?.daily_sales?.values() || [])]; }
const saleTotal = s => SC(s.cash) + SC(s.transfer);
function salesSum(list){
  const r = {cash:0, transfer:0, total:0, days:new Set(), by:{}};
  BRANCHES.forEach(b => r.by[b] = 0);
  list.forEach(s => { r.cash += SC(s.cash); r.transfer += SC(s.transfer); r.total += saleTotal(s); r.days.add(String(s.sale_date).slice(0, 10)); r.by[s.branch] = (r.by[s.branch] || 0) + saleTotal(s); });
  return r;
}
// ملخص للرئيسية: مبيع النهارده والشهر
function cashSummary(){
  const all = salesAll(), t = today(), mo = t.slice(0, 7);
  const X = shopExpByDay(), ex = f => Object.entries(X).filter(([d]) => f(d)).reduce((a, [, v]) => a + v.total, 0);
  return {today:salesSum(all.filter(s => String(s.sale_date).slice(0, 10) === t)), month:salesSum(all.filter(s => String(s.sale_date).startsWith(mo))), n:all.length,
    expToday:ex(d => d === t), expMonth:ex(d => d.startsWith(mo))};
}

// مصروفات المحل اليدوية لكل يوم وفرع
function shopExpByDay(){
  const out = {};
  for(const x of (store.eff?.expenses?.values() || [])){
    const d = String(x.exp_date).slice(0, 10), b = ['ورد', 'زهرة'].includes(x.branch) ? x.branch : 'مشترك';
    const D = out[d] ||= {ورد:0, زهرة:0, مشترك:0, total:0, items:[]};
    D[b] += SC(x.amount); D.total += SC(x.amount); D.items.push(x);
  }
  return out;
}
// تجميع المبيعات حسب الشهر (السنة-الشهر من نص التاريخ نفسه — مفيش تحويل توقيت فمفيش يوم بيتنقل لشهر تاني)
// كل الحسابات بالقروش (أعداد صحيحة) عشان مفيش كسور غلط
function salesByMonth(){
  const months = {};
  for(const s of salesAll()){
    const d = String(s.sale_date).slice(0, 10), mk = d.slice(0, 7);
    const M = months[mk] ||= {key:mk, days:{}, by:Object.fromEntries(BRANCHES.map(b => [b, 0])), total:0};
    const D = M.days[d] ||= {date:d, rows:{}, total:0};
    const v = saleTotal(s);
    // لو اتسجل نفس الفرع مرتين في نفس اليوم (من موبايلين من غير نت) بنجمعهم ومبنخفيش حاجة
    (D.rows[s.branch] ||= []).push(s); D.total += v; M.by[s.branch] = (M.by[s.branch] || 0) + v; M.total += v;
  }
  // المصروفات على نفس الأيام (حتى لو اليوم مفيهوش مبيع)
  for(const [d, X] of Object.entries(shopExpByDay())){
    const mk = d.slice(0, 7);
    const M = months[mk] ||= {key:mk, days:{}, by:Object.fromEntries(BRANCHES.map(b => [b, 0])), total:0};
    const D = M.days[d] ||= {date:d, rows:{}, total:0};
    D.exp = X; M.exp ||= {ورد:0, زهرة:0, مشترك:0, total:0};
    for(const k of ['ورد', 'زهرة', 'مشترك', 'total']) M.exp[k] += X[k];
  }
  return months;
}
const csMonthName = mk => { const [y, m] = mk.split('-').map(Number); return `${CS_MONTHS[m - 1]} ${y}`; };
const csDaysWord = n => n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : n <= 10 ? `${n} أيام` : `${n} يوم`;
const csNum = c => `<span class="m"><span class="num">${(c / 100).toLocaleString('en-US', {maximumFractionDigits:0})}</span> ج</span>`;
let cashOpen = null;   // الشهور المفتوحة

async function viewCash(){
  const t = today(), months = salesByMonth();
  const keys = Object.keys(months).sort().reverse();
  cashMonth = cashMonth || t.slice(0, 7);
  if(!['all', ...BRANCHES].includes(cashBranch)) cashBranch = 'all';
  const opts = [...new Set([t.slice(0, 7), cashMonth, ...keys])].sort().reverse();
  const M = months[cashMonth] || {by:Object.fromEntries(BRANCHES.map(b => [b, 0])), total:0, days:{}};
  const X = M.exp || {ورد:0, زهرة:0, مشترك:0, total:0};
  // الأرقام حسب الفرع المختار (الكل = الفرعين + المشترك)
  const saleOf = D => cashBranch === 'all' ? D.total : (D.rows[cashBranch] || []).reduce((a, r) => a + saleTotal(r), 0);
  const expOf = E => !E ? 0 : cashBranch === 'all' ? E.total : (E[cashBranch] || 0);
  const mSale = cashBranch === 'all' ? M.total : (M.by[cashBranch] || 0), mExp = expOf(X);
  const days = Object.keys(M.days).sort().reverse().filter(d => saleOf(M.days[d]) || expOf(M.days[d].exp));
  const m = c => `<span class="num">${(Math.abs(c) / 100).toLocaleString('en-US', {maximumFractionDigits:0})}</span> ج`;
  const n = c => `<span class="num">${(Math.abs(c) / 100).toLocaleString('en-US', {maximumFractionDigits:0})}</span><i class="cur"> ج</i>`;
  // كاش وفيزا (تحويلات) لكل يوم/فرع
  const cv = rows => rows.reduce((a, r) => (a.c += SC(r.cash), a.v += SC(r.transfer), a), {c:0, v:0});
  const cvOf = D => cv(cashBranch === 'all' ? Object.values(D.rows).flat() : (D.rows[cashBranch] || []));
  const cvCells = (c, v) => `<span class="sr-v"><small>كاش</small><b>${n(c)}</b></span><span class="sr-v"><small>فيزا</small><b class="vz">${n(v)}</b></span>`;
  const chip = k => `<button class="sp-chip ${cashBranch === k ? 'on' : ''}" onclick="cashSetBranch('${k}')">${k === 'all' ? I.layers + 'الكل' : I.store + 'فرع ' + k}</button>`;
  const row = d => { const D = M.days[d], sale = saleOf(D), ex = expOf(D.exp), net = sale - ex, pend = Object.values(D.rows).flat().some(r => r._pending);
    const brs = BRANCHES.filter(b => (D.rows[b] || []).length).join(' + ');
    const S = cvOf(D);
    return `<div class="srow sx4" onclick="cashDayExp('${d}')">
      <span class="sr-go">${I.chevL ? `<i style="display:inline-flex;transform:scaleX(-1)">${I.chevL}</i>` : '›'}</span>
      <span class="sr-ic">${I.cal}</span>
      <span class="sr-name"><b>${CS_DAYS[new Date(d + 'T12:00:00').getDay()]}${pend ? `<i class="tag pend-sync">${I.refresh}</i>` : ''}</b><small><span class="num">${fmtDate(d)}</span>${cashBranch === 'all' && brs ? `<span class="ph">${esc(brs)}</span>` : ''}</small></span>
      ${cvCells(S.c, S.v)}
      <span class="sr-v"><small>المصروفات</small><b class="${ex ? 'due' : ''}">${n(ex)}</b></span>
      <span class="sr-v"><small>الصافي</small><b class="${net < 0 ? 'due' : 'pay'}">${net < 0 ? '−' : ''}${n(net)}</b></span>
    </div>`; };
  // «الكل»: كل يوم عنوان صغير وتحته كل فرع في سطر لوحده (+ المشترك لو فيه مصروفات مشتركة)
  const brImg = {ورد:'icons/ward.png', زهرة:'icons/zahra.png'};
  const dayBlock = d => { const D = M.days[d], E = D.exp || {};
    const lines = [...BRANCHES, 'مشترك'].map(b => { const sale = (D.rows[b] || []).reduce((a, r) => a + saleTotal(r), 0), ex = E[b] || 0;
      if(!sale && !ex) return ''; const net = sale - ex, pend = (D.rows[b] || []).some(r => r._pending), S = cv(D.rows[b] || []);
      return `<div class="srow sx-br sx4" onclick="cashDayExp('${d}')">
        <span class="sr-ic">${brImg[b] ? `<img src="${brImg[b]}" alt="">` : I.layers}</span>
        <span class="sr-name"><b>${b === 'مشترك' ? 'مشترك' : 'فرع ' + b}${pend ? `<i class="tag pend-sync">${I.refresh}</i>` : ''}</b></span>
        ${cvCells(S.c, S.v)}
        <span class="sr-v"><small>المصروفات</small><b class="${ex ? 'due' : ''}">${n(ex)}</b></span>
        <span class="sr-v"><small>الصافي</small><b class="${net < 0 ? 'due' : 'pay'}">${net < 0 ? '−' : ''}${n(net)}</b></span>
      </div>`; }).join('');
    const tot = saleOf(D) - expOf(D.exp);
    return `<div class="sx-day"><div class="sx-dh"><b>${CS_DAYS[new Date(d + 'T12:00:00').getDay()]}</b><span class="num">${fmtDate(d)}</span><i>الصافي <b class="${tot < 0 ? 'due' : 'pay'}">${tot < 0 ? '−' : ''}${n(tot)}</b></i></div>${lines}</div>`; };
  shell({title:'المبيعات والمصروفات', nav:'more', page:{sub:'مبيع ومصروفات ورد وزهرة كل يوم — والصافي', icon:'store'}, body:`
    <div class="sp-search">
      <label class="cs-pick sx-month">${I.cal}<select onchange="cashMonth=this.value;viewCash()">${opts.map(k => `<option value="${k}" ${k === cashMonth ? 'selected' : ''}>${csMonthName(k)}</option>`).join('')}</select><span class="cs-pk-chev">${I.chevL}</span></label>
      <button class="sp-fbtn" onclick="go('/treasury')" aria-label="الخزينة">${I.safe}</button>
    </div>
    <div class="sp-sum">
      <div class="sp-t hl"><i>${I.coins2}</i><span>الصافي</span><b>${mSale - mExp < 0 ? '−' : ''}${m(mSale - mExp)}</b></div>
      <div class="sp-t"><i>${I.store}</i><span>المبيعات</span><b>${m(mSale)}</b></div>
      <div class="sp-t"><i>${I.expense}</i><span>المصروفات</span><b class="due">${m(mExp)}</b></div>
      <div class="sp-t"><i>${I.cal}</i><span>الأيام</span><b>${days.length}</b></div>
    </div>
    ${(() => { const T = Object.values(M.days).reduce((a, D) => { const x = cvOf(D); a.c += x.c; a.v += x.v; return a; }, {c:0, v:0});
      return T.c || T.v ? `<div class="sp-note sx-cv">${I.cash}كاش ${m(T.c)}<span>·</span>فيزا ${m(T.v)}</div>` : ''; })()}
    ${cashBranch === 'all' && X['مشترك'] ? `<div class="sp-note">${I.layers}منها مصروفات مشتركة ${m(X['مشترك'])}</div>` : ''}
    <div class="sp-chips">${chip('all')}${BRANCHES.map(chip).join('')}</div>
    <div class="sp-list list">
      ${days.length ? days.map(cashBranch === 'all' ? dayBlock : row).join('') : `<div class="card empty">${I.store}<div>مفيش مبيعات ولا مصروفات في ${csMonthName(cashMonth)}</div></div>`}
    </div>
    <div class="emp-adds"><button class="btn primary block add-sup" onclick="go('/sale')">${I.plus}تسجيل مبيع</button><button class="btn ghost block add-sup" onclick="go('/expense?from=cash')">${I.plus}تسجيل مصروف</button></div>
    <button class="link sx-all" onclick="go('/expenses')">كل المصروفات (مع الدفعات والأقساط والمرتبات)</button>
  `});
}
window.cashSetBranch = k => { cashBranch = k; try{ localStorage.setItem('mawredin_cash_branch', k); }catch(e){} viewCash(); };
// نفس الفرع متسجل أكتر من مرة في نفس اليوم: اختار تعدّل أنهي واحد
window.cashPick = (d, b) => {
  const rs = salesAll().filter(s => String(s.sale_date).slice(0, 10) === d && s.branch === b);
  openModal(`<h3>مبيعات ${b} يوم ${fmtDate(d)} متسجلة ${rs.length} مرات</h3>
    <div class="hint" style="margin-bottom:8px">غالبًا اتسجلت من موبايلين. الإجمالي بيجمعهم كلهم — لو واحدة مكررة افتحها وامسحها.</div>
    <div class="menu-list">${rs.map(r => `<button onclick="closeModal();go('/sale/${r.id}')">${I.edit}كاش ${smoney(SC(r.cash))} + تحويل ${smoney(SC(r.transfer))} = <b>${smoney(saleTotal(r))}</b> <small>${esc(who(r.created_by))}</small></button>`).join('')}</div>`);
};
window.cashToggle = mk => { cashOpen.has(mk) ? cashOpen.delete(mk) : cashOpen.add(mk); viewCash(); };
// مسح مبيعات يوم كامل (الفرعين) بعد التأكيد
window.cashDelDay = d => {
  const rows = salesAll().filter(s => String(s.sale_date).slice(0, 10) === d);
  if(!rows.length) return;
  openModal(`<h3>مسح مبيعات ${CS_DAYS[new Date(d + 'T12:00:00').getDay()]} ${fmtDate(d)}؟</h3>
    ${rows.map(s => `<div class="kv"><span>فرع ${esc(s.branch)}</span><b>${smoney(saleTotal(s))}</b></div>`).join('')}
    <div class="kv"><span>الإجمالي</span><b>${smoney(rows.reduce((a, s) => a + saleTotal(s), 0))}</b></div>
    <div class="hint" style="margin:8px 0 12px">لو عايز تمسح فرع واحد بس: دوس على مبيعاته وامسحه من جوه.</div>
    <div class="actions"><button class="btn danger" id="cd-ok">تأكيد المسح</button><button class="btn ghost" onclick="closeModal()">إلغاء</button></div>`);
  $('#cd-ok').onclick = async () => { busy(true); try{ for(const s of rows) await q(ldb.from('daily_sales').delete().eq('id', s.id)); closeModal(); toast('اتمسح'); viewCash(); }catch(e){ toast(errMsg(e), true); } finally{ busy(false); } };
};

// مصروفات المحل في يوم
window.cashDayExp = d => {
  const X = shopExpByDay()[d], S = salesAll().filter(s => String(s.sale_date).slice(0, 10) === d), st = S.reduce((a, s) => a + saleTotal(s), 0);
  openModal(`<h3>${CS_DAYS[new Date(d + 'T12:00:00').getDay()]} ${fmtDate(d)}</h3>
    ${BRANCHES.map(b => `<div class="kv"><span>مبيع ${b}</span><b>${smoney(S.filter(s => s.branch === b).reduce((a, s) => a + saleTotal(s), 0))}</b></div>`).join('')}
    <div class="ex-g"><div class="ex-gh"><b>المصروفات</b><span>${smoney(X?.total || 0)}</span></div>
      ${X ? X.items.map(x => `<button class="ex-it" onclick="closeModal();go('/expense/${x.id}')"><span><b>${esc(x.category || 'أخرى')} · ${esc(x.branch)}</b><small>${esc(x.notes || '')}</small></span><em>${smoney(SC(x.amount))}</em></button>`).join('') : '<div class="hint">مفيش مصروفات في اليوم ده</div>'}</div>
    <div class="kv" style="margin-top:6px"><span>صافي اليوم</span><b>${smoney(st - (X?.total || 0))}</b></div>
    <div class="actions" style="margin-top:10px"><button class="btn primary" onclick="closeModal();go('/expense?d=${d}&from=cash')">${I.plus}مصروف لليوم ده</button><button class="btn ghost" onclick="closeModal();go('/sale?d=${d}')">${I.plus}مبيع لليوم ده</button></div>
    ${S.length ? `<button class="link" style="display:block;margin:10px auto 0;color:#C0392B" onclick="closeModal();cashDelDay('${d}')">مسح مبيعات اليوم ده</button>` : ''}`);
};

/* =================== الخزينة (كاش المحل) — قراءة بس ===================
   مفيش حاجة بتتسجل جوه الخزينة: الرصيد بيتحسب من مكانه في كل الأقسام (أي تعديل أو مسح في الأصل بيظهر هنا على طول):
     + المبيع الكاش (daily_sales.cash)                 − مصروفات المحل (expenses)
     − دفعات الموردين الكاش                              − سداد الشيكات «نقدي»
     − أقساط القروض اللي اتسجلت «كاش»                    − صرف وسلف الموظفين (إلا اللي اتسجل «تحويل»)
     − الإيداع في البنك من الخزينة                        + السحب من البنك للخزينة
   الحساب بيبدأ من أول يوم مبيع متسجل (اللي قبله مبيتحسبش). كل الحسابات بالقروش. */
let trOpen = null;
function treasuryItems(){
  const E = store.eff || {}, out = [], d10 = v => String(v || '').slice(0, 10), sup = id => E.suppliers?.get(id)?.name || '';
  for(const s of (E.daily_sales?.values() || [])) if(SC(s.cash) > 0)
    out.push({d:d10(s.sale_date), amt:SC(s.cash), src:'sale', t:`مبيع كاش ${s.branch}`, sub:s.notes || '', pend:s._pending, go:`/sale/${s.id}`, c:s.created_at});
  for(const x of (E.expenses?.values() || []))
    out.push({d:d10(x.exp_date), amt:-SC(x.amount), src:'exp', t:`مصروف ${x.branch} — ${x.category || 'أخرى'}`, sub:x.notes || '', pend:x._pending, go:`/expense/${x.id}`, c:x.created_at});
  for(const p of (E.payments?.values() || [])){
    if(p.method === 'cash') out.push({d:d10(p.pay_date), amt:-SC(p.amount), src:'sup', t:`دفعة كاش — ${sup(p.supplier_id)}`, sub:p.notes || '', pend:p._pending, go:`/pay/${p.id}`, c:p.created_at});
    else if(p.method === 'check') for(const c of checkInfo(p).live) if(c.method === 'cash')
      out.push({d:d10(c.pay_date), amt:-SC(c.amount), src:'chk', t:`سداد شيك ${p.check_no || ''} نقدي — ${sup(p.supplier_id)}`, sub:c.notes || '', pend:c._pending, go:`/pay/${p.id}`, c:c.created_at});
  }
  for(const lp of (E.loan_payments?.values() || [])) if(lp.method === 'cash'){
    const L = E.loans?.get(lp.loan_id);
    out.push({d:d10(lp.pay_date), amt:-(SC(lp.amount) + SC(lp.penalty)), src:'loan', t:`قسط كاش ${L?.bank || 'قرض'}`, sub:lp.notes || '', pend:lp._pending, go:`/loan/${lp.loan_id}`, c:lp.created_at});
  }
  for(const x of (E.emp_transactions?.values() || [])){
    if((x.kind !== 'payment' && x.kind !== 'advance') || x.method === 'transfer') continue;
    out.push({d:d10(x.tx_date), amt:-Math.abs(SC(x.amount)), src:'emp', t:`${x.kind === 'advance' ? 'سلفة' : 'صرف'} — ${E.employees?.get(x.employee_id)?.name || ''}`, sub:x.notes || '', pend:x._pending, go:`/emp/${x.employee_id}`, c:x.created_at});
  }
  for(const m of (E.bank_moves?.values() || [])) if(m.kind === 'deposit' || m.kind === 'withdraw')
    out.push({d:d10(m.move_date), amt:(m.kind === 'withdraw' ? 1 : -1) * SC(m.amount), src:'bank', t:m.kind === 'withdraw' ? 'سحب من البنك للخزينة' : 'إيداع في البنك', sub:m.notes || '', pend:m._pending, go:`/bank-move/${m.id}`, c:m.created_at});
  const start = treasuryStart();
  return out.filter(x => x.d && x.amt && start && x.d >= start).sort((a, b) => a.d === b.d ? (b.amt > 0) - (a.amt > 0) || String(a.c || '').localeCompare(String(b.c || '')) : (a.d < b.d ? -1 : 1));
}
function treasuryStart(){ let s = ''; for(const x of (store.eff?.daily_sales?.values() || [])){ const d = String(x.sale_date).slice(0, 10); if(!s || d < s) s = d; } return s; }
function treasurySummary(){
  const items = treasuryItems(), mk = today().slice(0, 7); let bal = 0, inM = 0, outM = 0;
  for(const x of items){ bal += x.amt; if(x.d.startsWith(mk)){ if(x.amt > 0) inM += x.amt; else outM -= x.amt; } }
  return {bal, inM, outM, n:items.length, start:treasuryStart()};
}
async function viewTreasury(){
  const items = treasuryItems(), S = treasurySummary(), months = {}; let run = 0;
  for(const x of items){ run += x.amt; x.run = run; const M = months[x.d.slice(0, 7)] ||= {items:[], inn:0, out:0, end:0}; M.items.push(x); if(x.amt > 0) M.inn += x.amt; else M.out -= x.amt; M.end = run; }
  const keys = Object.keys(months).sort().reverse();
  if(!trOpen) trOpen = new Set([keys[0] || today().slice(0, 7)]);
  const m = c => `<span class="num">${(Math.abs(c) / 100).toLocaleString('en-US', {maximumFractionDigits:0})}</span> ج`, sm = c => c < 0 ? `(${m(c)})` : m(c);
  const ic = {sale:'store', exp:'expense', sup:'box', chk:'check', loan:'loan', emp:'users', bank:'bank'};
  const row = x => `<div class="item bk-it" onclick="go('${x.go}')">
      <div class="avatar bk-av ${x.amt > 0 ? 'in' : 'out'}">${I[ic[x.src]] || I.cash}</div>
      <div class="grow"><div class="t">${esc(x.t)}${x.pend ? ' <i class="tag pend-sync">على الجهاز</i>' : ''}</div><div class="s">${fmtDate(x.d)}${x.sub ? ' · ' + esc(x.sub) : ''}</div></div>
      <div class="bk-v"><b class="${x.amt > 0 ? 'ok' : 'debt'}"><span dir="ltr">${x.amt > 0 ? '+' : '−'}${(Math.abs(x.amt) / 100).toLocaleString('en-US', {maximumFractionDigits:0})}</span> ج</b><small>الرصيد ${sm(x.run)}</small></div></div>`;
  const month = k => { const M = months[k], open = trOpen.has(k);
    return `<section class="card cm ${open ? 'open' : ''}">
      <button class="cm-h" onclick="trToggle('${k}')" aria-expanded="${open}"><span class="cm-hi">${I.cal}</span>
        <span class="cm-ht"><b>${csMonthName(k)}</b><small>(${M.items.length} حركة)</small></span>
        <span class="cm-htot"><small>الرصيد آخر الشهر</small><b>${sm(M.end)}</b></span><span class="cm-chev">${I.chevL}</span></button>
      ${open ? `<div class="list bk-list">${M.items.slice().reverse().map(row).join('')}</div>` : ''}
      <div class="cm-sum ${open ? 'dark' : ''}"><span class="cm-sl">${I.safe}${csMonthName(k)}</span><span class="cm-sv"><small>داخل</small><b>${m(M.inn)}</b></span><span class="cm-sv"><small>خارج</small><b>${m(M.out)}</b></span></div>
    </section>`; };
  shell({title:'الخزينة', nav:'more', page:{sub:'رصيد الكاش — بيتحسب لوحده من كل الأقسام', icon:'safe', help:'trHelp()'}, body:`
    <div class="sp-sum bk-sum">
      <div class="sp-t hl"><i>${I.safe}</i><span>رصيد الخزينة</span><b>${sm(S.bal)}</b></div>
      <div class="sp-t"><i>${I.down}</i><span>داخل الشهر</span><b class="pay">${m(S.inM)}</b></div>
      <div class="sp-t"><i>${I.up}</i><span>خارج الشهر</span><b class="due">${m(S.outM)}</b></div>
    </div>
    <div class="sp-note">${I.cal}${S.start ? `الحساب بادئ من أول يوم مبيع متسجل ${fmtDate(S.start)} — مفيش حاجة بتتسجل هنا، كل حركة من مكانها` : 'الخزينة بتبدأ من أول يوم مبيع تسجله في «المبيعات والمصروفات»'}</div>
    ${keys.length ? keys.map(month).join('') : `<div class="card empty">${I.safe}<div>لسه مفيش حركات كاش</div></div>`}
  `});
}
window.trToggle = k => { trOpen.has(k) ? trOpen.delete(k) : trOpen.add(k); viewTreasury(); };
window.trHelp = () => openModal(`<h3>الخزينة بتتحسب إزاي؟</h3>
  <div class="hint" style="line-height:1.9">
    <div><b class="cred">داخل:</b> المبيع الكاش من «المبيعات والمصروفات»، والسحب من البنك للخزينة.</div>
    <div><b class="due">خارج:</b> مصروفات المحل، دفعات الموردين الكاش، سداد الشيكات «نقدي»، أقساط القروض «كاش»، صرف وسلف الموظفين (إلا «تحويل»)، والإيداع في البنك.</div>
    <div style="margin-top:8px">مفيش حاجة بتتسجل جوه الخزينة — كل حركة بتتعدل أو تتمسح من مكانها، والرصيد بيتحدث لوحده. التحويلات بتروح البنك مش الخزينة.</div>
    <div>الحساب بيبدأ من أول يوم مبيع متسجل.</div></div>`);

/* ---------- فورم المبيع ---------- */
async function formSale(id){
  const x = id ? store.eff.daily_sales.get(id) : null;
  if(id && !x) return go('/cash');
  const qp = new URLSearchParams(location.hash.split('?')[1] || '');
  const br = x?.branch || qp.get('b') || localStorage.getItem('mawredin_last_branch') || BRANCHES[0];
  formShell(x ? 'تعديل مبيع يوم' : 'تسجيل مبيع يوم', `
    <div class="field"><label>الفرع</label><div class="seg" id="sbr" style="grid-template-columns:1fr 1fr">
      ${BRANCHES.map(b => `<button type="button" data-v="${b}" class="${br === b ? 'on' : ''}" onclick="segPick(this);saleDup()">${b}</button>`).join('')}</div></div>
    <div class="field"><label>اليوم</label><input id="sdate" type="date" value="${x?.sale_date || qp.get('d') || today()}" onchange="saleDup()"></div>
    <div id="sdup"></div>
    <div class="field" id="f-cash"><label>مبيع كاش</label><input id="cash" class="amount-input" inputmode="numeric" placeholder="0" value="${x && Number(x.cash) ? x.cash : ''}"></div>
    <div class="field" id="f-transfer"><label>مبيع تحويلات</label><input id="transfer" class="amount-input" inputmode="numeric" placeholder="0" value="${x && Number(x.transfer) ? x.transfer : ''}">
      <div class="hint">انستاباي، محفظة، فيزا، تحويل بنكي… — بيدخل رصيد البنك</div></div>
    <div class="field"><label>تفاصيل التحويلات <small class="hint">(اختياري)</small></label><input id="tnote" value="${esc(x?.transfer_note || '')}" placeholder="مثلًا: انستاباي 2000 + فودافون كاش 500"></div>
    <div class="cs-live"><span>إجمالي مبيع اليوم</span><b id="stot">—</b></div>
    <div class="field"><label>ملاحظات</label><textarea id="notes" rows="2">${esc(x?.notes || '')}</textarea></div>
    ${x ? `<button type="button" class="btn danger block" style="margin-bottom:12px" onclick="saleDelete(${x.id})">${I.trash}مسح المبيع ده</button>` : ''}
  `, async () => {
    const branch = $('#sbr .on')?.dataset.v, d = $('#sdate').value;
    const cash = $('#cash').value.trim() ? readAmount($('#cash').value) : 0, tr = $('#transfer').value.trim() ? readAmount($('#transfer').value) : 0;
    if(!branch) return toast('اختار الفرع', true);
    if(!d) return toast('اختار اليوم', true);
    if(!(cash >= 0)) return markErr('cash', 'المبلغ غلط');
    if(!(tr >= 0)) return markErr('transfer', 'المبلغ غلط');
    if(!(cash > 0) && !(tr > 0)) return markErr('cash', 'اكتب مبيع الكاش أو التحويلات');
    const dup = saleFind(d, branch, x?.id);
    if(dup){ busy(false); return saleDupAsk(dup); }
    const row = {sale_date:d, branch, cash, transfer:tr, transfer_note:$('#tnote').value.trim() || null, notes:$('#notes').value.trim() || null};
    localStorage.setItem('mawredin_last_branch', branch);
    if(x){ await q(ldb.from('daily_sales').update(row).eq('id', x.id)); busy(false); toast('اتحفظ ✓'); cashOpen?.add(d.slice(0, 7)); history.back(); }
    else { await q(ldb.from('daily_sales').insert(row)); busy(false); toast(savedMsg('مبيع ' + branch)); cashMonth = d.slice(0, 7); cashOpen?.add(cashMonth); location.replace('#/cash'); }
  });
  const calc = () => { const c = readAmount($('#cash').value) || 0, t2 = readAmount($('#transfer').value) || 0; $('#stot').innerHTML = c || t2 ? smoney(SC(c) + SC(t2)) : '—'; };
  ['cash', 'transfer'].forEach(k => $('#' + k).addEventListener('input', calc));
  calc();
  window._saleId = x?.id || null; saleDup();
}
function saleFind(d, b, exceptId){ return salesAll().find(s => String(s.sale_date).slice(0, 10) === d && s.branch === b && s.id !== exceptId); }
// تنبيه وإنت بتسجل لو اليوم والفرع ليهم مبيع متسجل
window.saleDup = () => {
  const box = $('#sdup'); if(!box) return;
  const b = $('#sbr .on')?.dataset.v, d = $('#sdate').value, dup = b && d && saleFind(d, b, window._saleId);
  box.innerHTML = dup ? `<div class="sp-note" style="background:#FFF6E5;color:#8a5a00;margin-bottom:10px">${I.warn}<span>مبيع ${esc(b)} يوم ${fmtDate(d)} متسجل قبل كده (${smoney(saleTotal(dup))}). <a href="#/sale/${dup.id}" onclick="location.replace(this.href);return false">افتحه وعدّله</a></span></div>` : '';
};
function saleDupAsk(dup){
  openModal(`<h3>اليوم ده متسجل</h3><div class="kv"><span>الفرع</span><b>${esc(dup.branch)}</b></div><div class="kv"><span>اليوم</span><span>${fmtDate(dup.sale_date)}</span></div>
    <div class="kv"><span>المتسجل</span><b>${smoney(saleTotal(dup))}</b></div><div class="hint" style="margin:8px 0 12px">كل فرع ليه سجل واحد في اليوم. افتح المتسجل وعدّل الأرقام.</div>
    <div class="actions"><button class="btn primary" onclick="closeModal();location.replace('#/sale/${dup.id}')">افتح المتسجل</button><button class="btn ghost" onclick="closeModal()">رجوع</button></div>`);
}
window.saleDelete = id => {
  const s = store.eff.daily_sales.get(id);
  openModal(`<h3>مسح المبيع؟</h3><div class="kv"><span>الفرع</span><b>${esc(s.branch)}</b></div><div class="kv"><span>اليوم</span><span>${fmtDate(s.sale_date)}</span></div>
    <div class="kv"><span>الإجمالي</span><b>${smoney(saleTotal(s))}</b></div>
    <div class="actions" style="margin-top:12px"><button class="btn danger" id="sd-ok">تأكيد المسح</button><button class="btn ghost" onclick="closeModal()">إلغاء</button></div>`);
  $('#sd-ok').onclick = async () => { busy(true); try{ await q(ldb.from('daily_sales').delete().eq('id', id)); closeModal(); toast('اتمسح'); location.replace('#/cash'); }catch(e){ toast(errMsg(e), true); } finally{ busy(false); } };
};
