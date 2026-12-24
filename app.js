const STORAGE_KEY = 'registro_disenos_v2';

const CLIENT_COLORS = [
    { id: 'cyan', label: 'Cian', dot: 'bg-cyan-400', ring: 'ring-cyan-500/30', border: 'border-l-cyan-400', bg: 'bg-cyan-500/15', text: 'text-cyan-400' },
    { id: 'emerald', label: 'Esmeralda', dot: 'bg-emerald-400', ring: 'ring-emerald-500/30', border: 'border-l-emerald-400', bg: 'bg-emerald-500/15', text: 'text-emerald-400' },
    { id: 'amber', label: 'Ámbar', dot: 'bg-amber-400', ring: 'ring-amber-500/30', border: 'border-l-amber-400', bg: 'bg-amber-500/15', text: 'text-amber-400' },
    { id: 'rose', label: 'Rosa', dot: 'bg-rose-400', ring: 'ring-rose-500/30', border: 'border-l-rose-400', bg: 'bg-rose-500/15', text: 'text-rose-400' },
    { id: 'violet', label: 'Violeta', dot: 'bg-violet-400', ring: 'ring-violet-500/30', border: 'border-l-violet-400', bg: 'bg-violet-500/15', text: 'text-violet-400' },
    { id: 'blue', label: 'Azul', dot: 'bg-blue-400', ring: 'ring-blue-500/30', border: 'border-l-blue-400', bg: 'bg-blue-500/15', text: 'text-blue-400' }
];

const DEFAULT_PRODUCTS = [
    { id: 'p1', name: 'Flyer Promocional', category: 'Redes Sociales', price: 10 },
    { id: 'p2', name: 'Diseño Full Sublimación', category: 'Textil', price: 15 },
    { id: 'p3', name: 'Diseño para DTF', category: 'Textil', price: 8 },
    { id: 'p4', name: 'Diseño de Logo / Identidad', category: 'Branding', price: 35 },
    { id: 'p5', name: 'Banner / Gran Formato', category: 'Impresión', price: 12 }
];

const DEFAULT_CLIENTS = [
    { id: 'c1', name: 'Cliente Ejemplo', phone: '0414-0000000', color: 'cyan' }
];

const DEFAULT_TRANSACTIONS = [
    {
        id: 't1',
        date: new Date().toISOString().split('T')[0],
        clientId: 'c1',
        type: 'debt',
        title: 'Flyer Promocional',
        qty: 1,
        amount: 10,
        note: 'Diseño inicial de ejemplo'
    }
];

let memoryStore = null;
let state = {
    clients: [],
    products: [],
    transactions: [],
    sheetsUrl: '',
    historyFilter: 'all',
    historyWeekOffset: 0
};
let activeClientDetailId = null;
let pendingDelete = null; // { type: 'client' | 'transaction', id: string }

function getClientColor(colorId) {
    return CLIENT_COLORS.find(c => c.id === colorId) || CLIENT_COLORS[0];
}

function safeStorageGet() {
    try {
        return window.localStorage.getItem(STORAGE_KEY);
    } catch (e) {
        return memoryStore;
    }
}

function safeStorageSet(val) {
    memoryStore = val;
    try {
        window.localStorage.setItem(STORAGE_KEY, val);
    } catch (e) {
        // Fallback silencioso en memoria
    }
}

function loadState() {
    try {
        const raw = safeStorageGet();
        if (raw) {
            const parsed = JSON.parse(raw);
            state.clients = Array.isArray(parsed.clients) ? parsed.clients : DEFAULT_CLIENTS.map(x => ({ ...x }));
            state.products = Array.isArray(parsed.products) ? parsed.products : DEFAULT_PRODUCTS.map(x => ({ ...x }));
            state.transactions = Array.isArray(parsed.transactions) ? parsed.transactions : DEFAULT_TRANSACTIONS.map(x => ({ ...x }));
            state.sheetsUrl = parsed.sheetsUrl || '';
        } else {
            state.clients = DEFAULT_CLIENTS.map(x => ({ ...x }));
            state.products = DEFAULT_PRODUCTS.map(x => ({ ...x }));
            state.transactions = DEFAULT_TRANSACTIONS.map(x => ({ ...x }));
            saveState();
        }
    } catch (e) {
        state.clients = DEFAULT_CLIENTS.map(x => ({ ...x }));
        state.products = DEFAULT_PRODUCTS.map(x => ({ ...x }));
        state.transactions = DEFAULT_TRANSACTIONS.map(x => ({ ...x }));
    }
    const urlInput = document.getElementById('sheetsUrlInput');
    if (urlInput) urlInput.value = state.sheetsUrl;
}

function saveState() {
    safeStorageSet(JSON.stringify({
        clients: state.clients,
        products: state.products,
        transactions: state.transactions,
        sheetsUrl: state.sheetsUrl
    }));
}

function formatUSD(num) {
    return '$' + Number(num || 0).toFixed(2);
}

function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
}

function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
}

function isDesignCompleted(tx) {
    return (tx.status || 'completed') === 'completed';
}

function getTxAmountForBalance(tx) {
    const amt = Number(tx.amount || 0);
    if (tx.type === 'payment') return -amt;
    if (tx.type === 'debt') return isDesignCompleted(tx) ? amt : 0;
    return 0;
}

function getClientStats(clientId) {
    let billed = 0, paid = 0, inProgress = 0;
    state.transactions.forEach(t => {
        if (t.clientId === clientId) {
            const amt = Number(t.amount || 0);
            if (t.type === 'debt') {
                if (isDesignCompleted(t)) billed += amt;
                else inProgress += amt;
            }
            if (t.type === 'payment') paid += amt;
        }
    });
    return { billed, paid, inProgress, pending: billed - paid };
}

// Modales
window.closeModal = function(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.add('hidden');
};

// Navegación
window.openTab = function(tabName) {
    document.querySelectorAll('.tab-view').forEach(s => s.classList.add('hidden'));
    const target = document.getElementById('tab-' + tabName);
    if (target) target.classList.remove('hidden');

    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.remove('text-cyan-400');
        btn.classList.add('text-slate-400');
    });
    const activeBtn = document.getElementById('nav-' + tabName);
    if (activeBtn) {
        activeBtn.classList.add('text-cyan-400');
        activeBtn.classList.remove('text-slate-400');
    }

    renderAll();
};

function renderAll() {
    renderHome();
    renderClients();
    renderProducts();
    renderHistory();
}

window.scrollToInProgressDesigns = function() {
    const section = document.getElementById('homeInProgressSection');
    if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

function renderHome() {
    let totalBilled = 0, totalPaid = 0;
    state.transactions.forEach(t => {
        const amt = Number(t.amount || 0);
        if (t.type === 'debt' && isDesignCompleted(t)) totalBilled += amt;
        if (t.type === 'payment') totalPaid += amt;
    });
    const totalPending = totalBilled - totalPaid;

    document.getElementById('kpiBilled').textContent = formatUSD(totalBilled);
    document.getElementById('kpiPaid').textContent = formatUSD(totalPaid);
    document.getElementById('kpiPending').textContent = formatUSD(totalPending);

    const pendingClients = state.clients
        .map(c => ({ ...c, ...getClientStats(c.id) }))
        .filter(c => c.pending > 0.009)
        .sort((a, b) => b.pending - a.pending);

    // Diseños en proceso (prioridad FIFO: los que se encargaron primero)
    const inProgressDesigns = state.transactions
        .map((t, idx) => ({ tx: t, idx }))
        .filter(({ tx }) => tx.type === 'debt' && !isDesignCompleted(tx))
        .sort((a, b) => {
            const da = parseDateLocal(a.tx.date).getTime();
            const db = parseDateLocal(b.tx.date).getTime();
            if (da !== db) return da - db;
            return a.idx - b.idx;
        })
        .map(({ tx }) => tx);

    const pendingDesignsBadge = document.getElementById('pendingDesignsBadge');
    if (pendingDesignsBadge) {
        pendingDesignsBadge.textContent = `${inProgressDesigns.length} pendiente${inProgressDesigns.length === 1 ? '' : 's'}`;
    }

    const uncollectedBadge = document.getElementById('uncollectedBadge');
    if (uncollectedBadge) {
        uncollectedBadge.textContent = `${pendingClients.length} por cobrar`;
    }

    const inProgressCountEl = document.getElementById('homeInProgressCount');
    if (inProgressCountEl) {
        inProgressCountEl.textContent = `${inProgressDesigns.length} tarea${inProgressDesigns.length === 1 ? '' : 's'}`;
    }

    const inProgressContainer = document.getElementById('homeInProgressList');
    if (inProgressContainer) {
        if (inProgressDesigns.length === 0) {
            inProgressContainer.innerHTML = `<div class="rounded-2xl bg-slate-800/50 border border-slate-800 p-4 text-center text-xs text-slate-400">No hay diseños en proceso por hacer.</div>`;
        } else {
            const clientMap = Object.fromEntries(state.clients.map(c => [c.id, c]));
            inProgressContainer.innerHTML = inProgressDesigns.map((t, i) => {
                const cObj = clientMap[t.clientId];
                const cName = cObj ? cObj.name : 'Cliente eliminado';
                const col = cObj ? getClientColor(cObj.color) : CLIENT_COLORS[0];
                return `
                    <div class="flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-slate-800 border border-slate-700/60 border-l-4 ${col.border}">
                        <div class="min-w-0 pr-3">
                            <div class="flex items-center gap-2">
                                <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25 shrink-0">#${i + 1}</span>
                                <p class="text-xs font-semibold text-white truncate">${escapeHtml(t.title || 'Diseño')}${t.qty > 1 ? ` <span class="text-slate-400 font-normal">x${t.qty}</span>` : ''}</p>
                            </div>
                            <p class="text-[11px] text-slate-400 truncate mt-0.5">${escapeHtml(cName)} · ${t.date}</p>
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                            <span class="text-xs font-bold text-amber-300">${formatUSD(t.amount)}</span>
                            <button type="button" onclick="event.stopPropagation(); toggleDesignStatus('${t.id}')" class="px-2 py-1 rounded-lg text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 transition" title="Marcar como finalizado">Finalizar</button>
                        </div>
                    </div>
                `;
            }).join('');
        }
    }

    const container = document.getElementById('homePendingList');
    if (pendingClients.length === 0) {
        container.innerHTML = `<div class="rounded-2xl bg-slate-800/50 border border-slate-800 p-6 text-center text-xs text-slate-400">¡Todo al día! Ningún cliente tiene saldo pendiente.</div>`;
        return;
    }

    container.innerHTML = pendingClients.map(c => {
        const col = getClientColor(c.color);
        return `
            <div onclick="openClientDetail('${c.id}')" class="flex items-center justify-between p-3.5 rounded-2xl bg-slate-800 border border-slate-700/60 border-l-4 ${col.border} active:scale-[0.99] transition cursor-pointer">
                <div class="flex items-center gap-2.5 min-w-0 pr-3">
                    <span class="w-2.5 h-2.5 rounded-full ${col.dot} shrink-0"></span>
                    <div class="min-w-0">
                        <p class="text-sm font-semibold text-white truncate">${escapeHtml(c.name)}</p>
                        <p class="text-[11px] text-slate-400">Abonado: ${formatUSD(c.paid)} / Total: ${formatUSD(c.billed)}</p>
                    </div>
                </div>
                <div class="text-right shrink-0">
                    <span class="text-sm font-bold text-amber-400 block">${formatUSD(c.pending)}</span>
                    <span class="text-[10px] text-slate-400">Debe</span>
                </div>
            </div>
        `;
    }).join('');
}

window.renderClients = function() {
    const query = (document.getElementById('clientSearch').value || '').toLowerCase();
    const list = state.clients
        .filter(c => c.name.toLowerCase().includes(query) || (c.phone || '').toLowerCase().includes(query))
        .map(c => ({ ...c, ...getClientStats(c.id) }));

    const container = document.getElementById('clientsList');
    if (list.length === 0) {
        container.innerHTML = `<div class="rounded-2xl bg-slate-800/50 border border-slate-800 p-6 text-center text-xs text-slate-400">No se encontraron clientes.</div>`;
        return;
    }

    container.innerHTML = list.map(c => {
        const col = getClientColor(c.color);
        const isOwing = c.pending > 0.009;
        const badgeColor = isOwing ? 'text-amber-400 bg-amber-500/10 border-amber-500/20' : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
        const statusText = isOwing ? `Debe ${formatUSD(c.pending)}` : 'Al día';
        return `
            <div onclick="openClientDetail('${c.id}')" class="flex items-center justify-between p-3.5 rounded-2xl bg-slate-800 border border-slate-700/60 border-l-4 ${col.border} active:scale-[0.99] transition cursor-pointer">
                <div class="flex items-center gap-2.5 min-w-0 pr-2">
                    <span class="w-3 h-3 rounded-full ${col.dot} shrink-0 ring-4 ${col.ring}"></span>
                    <div class="min-w-0">
                        <p class="text-sm font-semibold text-white truncate">${escapeHtml(c.name)}</p>
                        <p class="text-[11px] text-slate-400 truncate">${escapeHtml(c.phone || 'Sin teléfono')}</p>
                    </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <span class="px-2 py-1 rounded-xl text-[11px] font-semibold border ${badgeColor}">${statusText}</span>
                    <button type="button" onclick="event.stopPropagation(); openClientModal('${c.id}')" class="p-1.5 rounded-lg bg-slate-700/80 text-slate-300 hover:text-white transition" title="Editar cliente">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" /></svg>
                    </button>
                    <button type="button" onclick="event.stopPropagation(); askDeleteClient('${c.id}')" class="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 transition" title="Eliminar cliente">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" /></svg>
                    </button>
                </div>
            </div>
        `;
    }).join('');
};

function renderProducts() {
    const container = document.getElementById('productsList');
    if (state.products.length === 0) {
        container.innerHTML = `<div class="rounded-2xl bg-slate-800/50 border border-slate-800 p-6 text-center text-xs text-slate-400">Agrega tus servicios de diseño aquí.</div>`;
        return;
    }
    container.innerHTML = state.products.map(p => `
        <div class="flex items-center justify-between p-3.5 rounded-2xl bg-slate-800 border border-slate-700/60">
            <div class="min-w-0 pr-2">
                <p class="text-sm font-semibold text-white truncate">${escapeHtml(p.name)}</p>
                <p class="text-[11px] text-slate-400">${escapeHtml(p.category || 'Diseño Gráfico')}</p>
            </div>
            <div class="flex items-center gap-2 shrink-0">
                <span class="text-sm font-bold text-cyan-400 mr-1">${formatUSD(p.price)}</span>
                <button type="button" onclick="openProductModal('${p.id}')" class="p-2 rounded-lg bg-slate-700/80 text-slate-300 hover:text-white" title="Editar">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" /></svg>
                </button>
                <button type="button" onclick="deleteProduct('${p.id}')" class="p-2 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20" title="Eliminar">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" /></svg>
                </button>
            </div>
        </div>
    `).join('');
}

window.setHistoryFilter = function(filter) {
    state.historyFilter = filter;
    ['all', 'debt', 'payment'].forEach(f => {
        const btn = document.getElementById('filter-' + f);
        if (!btn) return;
        if (f === filter) {
            btn.className = 'filter-chip px-3.5 py-1.5 rounded-full text-xs font-semibold bg-cyan-500 text-slate-950 whitespace-nowrap transition';
        } else {
            btn.className = 'filter-chip px-3.5 py-1.5 rounded-full text-xs font-semibold bg-slate-800 text-slate-300 border border-slate-700 whitespace-nowrap transition';
        }
    });
    renderHistory();
};

// Utilidades de semana (Domingo 00:00 -> Sábado 23:59:59)
function parseDateLocal(dateStr) {
    const parts = String(dateStr || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return new Date();
    return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
}

function formatShortDate(dateObj) {
    const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    return `${dateObj.getDate()} ${months[dateObj.getMonth()]}`;
}

function getWeekBounds(offset) {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    // Retrocede hasta el domingo de la semana actual (getDay() === 0 es domingo)
    start.setDate(start.getDate() - start.getDay() + (offset * 7));
    start.setHours(0, 0, 0, 0);

    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return { start, end };
}

window.changeHistoryWeek = function(delta) {
    state.historyWeekOffset += delta;
    if (state.historyWeekOffset > 0) state.historyWeekOffset = 0;
    renderHistory();
};

window.renderHistory = function() {
    const query = (document.getElementById('historySearch').value || '').toLowerCase();
    const clientMap = Object.fromEntries(state.clients.map(c => [c.id, c]));

    const { start, end } = getWeekBounds(state.historyWeekOffset);
    const labelEl = document.getElementById('historyWeekLabel');
    const rangeEl = document.getElementById('historyWeekRange');
    const nextBtn = document.getElementById('nextWeekBtn');

    if (state.historyWeekOffset === 0) {
        labelEl.textContent = 'Semana actual';
    } else if (state.historyWeekOffset === -1) {
        labelEl.textContent = 'Semana anterior';
    } else {
        labelEl.textContent = `Hace ${Math.abs(state.historyWeekOffset)} semanas`;
    }
    rangeEl.textContent = `Dom ${formatShortDate(start)} – Sáb ${formatShortDate(end)} (medianoche)`;
    if (nextBtn) {
        nextBtn.disabled = state.historyWeekOffset >= 0;
        nextBtn.classList.toggle('opacity-40', state.historyWeekOffset >= 0);
    }

    // Cálculo de saldo acumulado antes de la semana y movimientos de la semana
    let carryBalance = 0; // > 0 deuda pendiente, < 0 saldo a favor / abono adelantado
    let weekBilled = 0;
    let weekPaid = 0;
    let weekCompletedCount = 0;
    let weekCompletedUnits = 0;
    const weekTx = [];

    state.transactions.forEach(t => {
        const txDate = parseDateLocal(t.date);
        const amt = Number(t.amount || 0);
        if (txDate < start) {
            carryBalance += getTxAmountForBalance(t);
        } else if (txDate >= start && txDate <= end) {
            if (t.type === 'debt' && isDesignCompleted(t)) {
                weekBilled += amt;
                weekCompletedCount += 1;
                weekCompletedUnits += Math.max(1, Number(t.qty || 1));
            }
            if (t.type === 'payment') weekPaid += amt;
            weekTx.push(t);
        }
    });

    const finalBalance = carryBalance + weekBilled - weekPaid;

    const carryAmtEl = document.getElementById('weekCarryAmount');
    const carryLblEl = document.getElementById('weekCarryLabel');
    if (carryBalance > 0.009) {
        carryAmtEl.textContent = formatUSD(carryBalance);
        carryAmtEl.className = 'text-sm font-bold text-amber-400';
        carryLblEl.textContent = 'Deuda pendiente';
    } else if (carryBalance < -0.009) {
        carryAmtEl.textContent = formatUSD(Math.abs(carryBalance));
        carryAmtEl.className = 'text-sm font-bold text-emerald-400';
        carryLblEl.textContent = 'Abono a favor';
    } else {
        carryAmtEl.textContent = '$0.00';
        carryAmtEl.className = 'text-sm font-bold text-slate-300';
        carryLblEl.textContent = 'Al día';
    }

    const finalAmtEl = document.getElementById('weekFinalAmount');
    const finalLblEl = document.getElementById('weekFinalLabel');
    if (finalBalance > 0.009) {
        finalAmtEl.textContent = formatUSD(finalBalance);
        finalAmtEl.className = 'text-sm font-bold text-amber-400';
        finalLblEl.textContent = 'Debe al cierre';
    } else if (finalBalance < -0.009) {
        finalAmtEl.textContent = formatUSD(Math.abs(finalBalance));
        finalAmtEl.className = 'text-sm font-bold text-emerald-400';
        finalLblEl.textContent = 'A favor al cierre';
    } else {
        finalAmtEl.textContent = '$0.00';
        finalAmtEl.className = 'text-sm font-bold text-slate-300';
        finalLblEl.textContent = 'Al día';
    }

    document.getElementById('weekBilled').textContent = formatUSD(weekBilled);
    document.getElementById('weekPaid').textContent = formatUSD(weekPaid);
    const weekCountEl = document.getElementById('weekCompletedCount');
    if (weekCountEl) {
        const pedidosTxt = `${weekCompletedCount} pedido${weekCompletedCount === 1 ? '' : 's'}`;
        weekCountEl.textContent = weekCompletedUnits !== weekCompletedCount
            ? `${pedidosTxt} (${weekCompletedUnits} uds)`
            : pedidosTxt;
    }

    const list = [...weekTx].reverse().filter(t => {
        if (state.historyFilter !== 'all' && t.type !== state.historyFilter) return false;
        const cObj = clientMap[t.clientId];
        const cName = (cObj ? cObj.name : '').toLowerCase();
        return cName.includes(query) || (t.title || '').toLowerCase().includes(query) || (t.note || '').toLowerCase().includes(query);
    });

    const container = document.getElementById('historyList');
    if (list.length === 0) {
        container.innerHTML = `<div class="rounded-2xl bg-slate-800/50 border border-slate-800 p-6 text-center text-xs text-slate-400">Sin movimientos registrados en esta semana.</div>`;
        return;
    }

    container.innerHTML = list.map(t => {
        const isDebt = t.type === 'debt';
        const completed = isDesignCompleted(t);
        const cObj = clientMap[t.clientId];
        const cName = cObj ? cObj.name : 'Cliente eliminado';
        const col = cObj ? getClientColor(cObj.color) : null;
        const badgeClass = col ? `${col.bg} ${col.text}` : 'bg-slate-700 text-slate-300';
        const statusBtn = isDebt
            ? `<button type="button" onclick="event.stopPropagation(); toggleDesignStatus('${t.id}')" class="px-1.5 py-0.5 rounded-md text-[10px] font-semibold border transition ${completed ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' : 'bg-amber-500/15 text-amber-300 border-amber-500/30'}" title="Cambiar estado">${completed ? 'Finalizado' : 'En proceso'}</button>`
            : `<span class="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-emerald-500/10 text-emerald-400">Pago Móvil</span>`;
        const amountClass = !isDebt
            ? 'text-emerald-400'
            : (completed ? 'text-cyan-400' : 'text-amber-300/80');
        return `
            <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-800 border border-slate-700/60">
                <div class="min-w-0 pr-2">
                    <div class="flex items-center gap-1.5">
                        <span class="w-2 h-2 rounded-full ${isDebt ? (completed ? 'bg-cyan-400' : 'bg-amber-400') : 'bg-emerald-400'} shrink-0"></span>
                        <p class="text-xs font-semibold text-white truncate">${escapeHtml(isDebt ? t.title : 'Abono')}${isDebt && t.qty ? ` <span class="text-slate-400 font-normal">x${t.qty}</span>` : ''}</p>
                        ${statusBtn}
                    </div>
                    <div class="flex items-center gap-1.5 mt-0.5">
                        <span class="px-1.5 py-0.5 rounded text-[10px] font-medium ${badgeClass} truncate max-w-[125px] shrink-0">${escapeHtml(cName)}</span>
                        ${isDebt && t.note ? `<span class="text-[10px] text-slate-400 truncate">${escapeHtml(t.note)}</span>` : ''}
                    </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <div class="text-right">
                        <span class="text-xs font-bold block leading-tight ${amountClass}">${isDebt ? '+' : '-'}${formatUSD(t.amount)}</span>
                        <span class="text-[10px] text-slate-400 block">${t.date}</span>
                    </div>
                    <button type="button" onclick="askDeleteTransaction('${t.id}')" class="p-1 text-slate-500 hover:text-rose-400" title="Borrar">
                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>
            </div>
        `;
    }).join('');
};

// Detalle de Cliente
window.openClientDetail = function(clientId) {
    activeClientDetailId = clientId;
    const client = state.clients.find(c => c.id === clientId);
    if (!client) return;
    const stats = getClientStats(clientId);
    const col = getClientColor(client.color);

    document.getElementById('detailClientColorDot').className = `w-3.5 h-3.5 rounded-full ${col.dot} shrink-0 ring-4 ${col.ring}`;
    document.getElementById('detailClientName').textContent = client.name;
    document.getElementById('detailClientPhone').textContent = client.phone || 'Sin teléfono';
    document.getElementById('detailBilled').textContent = formatUSD(stats.billed);
    document.getElementById('detailPaid').textContent = formatUSD(stats.paid);
    const pendingEl = document.getElementById('detailPending');
    pendingEl.textContent = formatUSD(stats.pending);
    pendingEl.className = 'text-sm font-bold ' + (stats.pending > 0.009 ? 'text-amber-400' : 'text-emerald-400');

    document.getElementById('detailEditClientBtn').onclick = () => { closeModal('clientDetailModal'); openClientModal(clientId); };
    document.getElementById('detailDeleteClientBtn').onclick = () => { askDeleteClient(clientId); };
    document.getElementById('detailAddDebtBtn').onclick = () => { closeModal('clientDetailModal'); openDebtModal(clientId); };
    document.getElementById('detailAddPaymentBtn').onclick = () => { closeModal('clientDetailModal'); openPaymentModal(clientId); };

    const txList = state.transactions.filter(t => t.clientId === clientId).reverse();
    const txContainer = document.getElementById('detailTransactionsList');
    if (txList.length === 0) {
        txContainer.innerHTML = `<div class="rounded-xl bg-slate-800/50 p-4 text-center text-xs text-slate-400">Sin movimientos aún.</div>`;
    } else {
        txContainer.innerHTML = txList.map(t => {
            const isDebt = t.type === 'debt';
            const completed = isDesignCompleted(t);
            const qtyLabel = isDebt && t.qty ? ` <span class="text-cyan-400 font-bold">x${t.qty}</span>` : '';
            const statusBadge = isDebt
                ? `<button type="button" onclick="toggleDesignStatus('${t.id}')" class="ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-semibold border ${completed ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' : 'bg-amber-500/15 text-amber-300 border-amber-500/30'}">${completed ? 'Finalizado' : 'En proceso'}</button>`
                : `<span class="ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-medium bg-emerald-500/10 text-emerald-400">Pago Móvil</span>`;
            return `
                <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-800/80 border border-slate-700/50">
                    <div class="min-w-0 pr-2">
                        <div class="flex items-center flex-wrap gap-1">
                            <p class="text-xs font-semibold text-white truncate">${escapeHtml(isDebt ? t.title : 'Abono')}${qtyLabel}</p>
                            ${statusBadge}
                        </div>
                        <p class="text-[10px] text-slate-400">${t.date}${isDebt && t.note ? ' · ' + escapeHtml(t.note) : ''}</p>
                    </div>
                    <span class="text-xs font-bold ${isDebt ? (completed ? 'text-cyan-400' : 'text-amber-300/80') : 'text-emerald-400'} shrink-0">${isDebt ? '+' : '-'}${formatUSD(t.amount)}</span>
                </div>
            `;
        }).join('');
    }

    document.getElementById('clientDetailModal').classList.remove('hidden');
};

// Color Picker & Clientes
function renderColorPicker(selectedColor) {
    const container = document.getElementById('clientColorPicker');
    container.innerHTML = CLIENT_COLORS.map(c => {
        const isSelected = c.id === selectedColor;
        return `
            <button type="button" onclick="selectClientColor('${c.id}')" title="${c.label}" class="h-10 rounded-xl flex items-center justify-center border transition active:scale-95 ${isSelected ? 'bg-slate-700 border-white ring-2 ' + c.ring : 'bg-slate-800 border-slate-700 hover:border-slate-500'}">
                <span class="w-5 h-5 rounded-full ${c.dot}"></span>
            </button>
        `;
    }).join('');
}

window.selectClientColor = function(colorId) {
    document.getElementById('clientColorInput').value = colorId;
    renderColorPicker(colorId);
};

window.openClientModal = function(clientId) {
    const client = clientId ? state.clients.find(c => c.id === clientId) : null;
    document.getElementById('clientModalTitle').textContent = client ? 'Editar Cliente' : 'Nuevo Cliente';
    document.getElementById('clientSubmitBtn').textContent = client ? 'Guardar Cambios' : 'Crear Cliente';
    document.getElementById('clientIdInput').value = client ? client.id : '';
    document.getElementById('clientNameInput').value = client ? client.name : '';
    document.getElementById('clientPhoneInput').value = client ? (client.phone || '') : '';
    const initialColor = client ? (client.color || 'cyan') : 'cyan';
    document.getElementById('clientColorInput').value = initialColor;
    renderColorPicker(initialColor);
    document.getElementById('newClientModal').classList.remove('hidden');
};

window.saveClient = function(e) {
    e.preventDefault();
    const id = document.getElementById('clientIdInput').value;
    const name = document.getElementById('clientNameInput').value.trim();
    const phone = document.getElementById('clientPhoneInput').value.trim();
    const color = document.getElementById('clientColorInput').value || 'cyan';
    if (!name) return;

    if (id) {
        const idx = state.clients.findIndex(c => c.id === id);
        if (idx >= 0) state.clients[idx] = { ...state.clients[idx], name, phone, color };
        showToast('Cliente actualizado');
    } else {
        state.clients.push({ id: 'c_' + Date.now(), name, phone, color });
        showToast('Cliente creado');
    }
    saveState();
    closeModal('newClientModal');
    renderAll();
};

window.askDeleteClient = function(clientId) {
    const client = state.clients.find(c => c.id === clientId);
    if (!client) return;
    pendingDelete = { type: 'client', id: clientId };
    const titleEl = document.getElementById('confirmDeleteTitle');
    const msgEl = document.getElementById('confirmDeleteMessage');
    if (titleEl) titleEl.textContent = 'Eliminar cliente';
    if (msgEl) msgEl.textContent = `¿Eliminar a "${client.name}" y todos sus movimientos asociados?`;
    document.getElementById('confirmDeleteModal').classList.remove('hidden');
};

window.askDeleteTransaction = function(txId) {
    const tx = state.transactions.find(t => t.id === txId);
    if (!tx) return;
    pendingDelete = { type: 'transaction', id: txId };
    const label = tx.type === 'debt' ? (tx.title || 'Diseño') : 'Abono';
    const titleEl = document.getElementById('confirmDeleteTitle');
    const msgEl = document.getElementById('confirmDeleteMessage');
    if (titleEl) titleEl.textContent = 'Eliminar movimiento';
    if (msgEl) msgEl.textContent = `¿Seguro que deseas eliminar "${label}" (${formatUSD(tx.amount)})?`;
    document.getElementById('confirmDeleteModal').classList.remove('hidden');
};

window.toggleDesignStatus = function(txId) {
    const idx = state.transactions.findIndex(t => t.id === txId);
    if (idx < 0) return;
    const current = isDesignCompleted(state.transactions[idx]);
    state.transactions[idx] = {
        ...state.transactions[idx],
        status: current ? 'in_progress' : 'completed'
    };
    saveState();
    renderAll();
    if (activeClientDetailId && !document.getElementById('clientDetailModal').classList.contains('hidden')) {
        openClientDetail(activeClientDetailId);
    }
    showToast(current ? 'Marcado como En proceso' : 'Marcado como Finalizado');
};

function confirmDeleteAction() {
    if (!pendingDelete) return;
    const { type, id } = pendingDelete;
    pendingDelete = null;

    if (type === 'client') {
        const client = state.clients.find(c => c.id === id);
        state.clients = state.clients.filter(c => c.id !== id);
        state.transactions = state.transactions.filter(t => t.clientId !== id);
        saveState();
        closeModal('confirmDeleteModal');
        closeModal('clientDetailModal');
        renderAll();
        showToast(`Cliente "${client ? client.name : ''}" eliminado`);
    } else if (type === 'transaction') {
        state.transactions = state.transactions.filter(x => x.id !== id);
        saveState();
        closeModal('confirmDeleteModal');
        renderAll();
        if (activeClientDetailId && !document.getElementById('clientDetailModal').classList.contains('hidden')) {
            openClientDetail(activeClientDetailId);
        }
        showToast('Movimiento eliminado');
    }
}

// Deudas / Diseños
window.openDebtModal = function(preselectedClientId) {
    if (state.clients.length === 0) {
        showToast('Primero crea un cliente');
        openClientModal();
        return;
    }
    if (state.products.length === 0) {
        showToast('Primero agrega un servicio en el catálogo');
        openTab('products');
        return;
    }
    const cSelect = document.getElementById('debtClientSelect');
    cSelect.innerHTML = state.clients.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('');
    if (preselectedClientId) cSelect.value = preselectedClientId;

    const pSelect = document.getElementById('debtProductSelect');
    pSelect.innerHTML = state.products.map(p => `<option value="${p.id}" data-price="${p.price}">${escapeHtml(p.name)} (${formatUSD(p.price)})</option>`).join('');

    document.getElementById('debtQty').value = 1;
    const statusEl = document.getElementById('debtStatus');
    if (statusEl) statusEl.value = 'in_progress';
    document.getElementById('debtNote').value = '';
    updateDebtPrice();
    document.getElementById('debtModal').classList.remove('hidden');
};

window.updateDebtPrice = function() {
    const pSelect = document.getElementById('debtProductSelect');
    const selected = pSelect.options[pSelect.selectedIndex];
    const price = selected ? Number(selected.dataset.price || 0) : 0;
    const qty = Math.max(1, Number(document.getElementById('debtQty').value || 1));
    document.getElementById('debtTotal').value = (price * qty).toFixed(2);
};

window.saveDebt = function(e) {
    e.preventDefault();
    const clientId = document.getElementById('debtClientSelect').value;
    const product = state.products.find(p => p.id === document.getElementById('debtProductSelect').value);
    const qty = Math.max(1, Number(document.getElementById('debtQty').value || 1));
    const total = Math.max(0, Number(document.getElementById('debtTotal').value || 0));
    const note = document.getElementById('debtNote').value.trim();

    const statusEl = document.getElementById('debtStatus');
    const status = statusEl ? statusEl.value : 'in_progress';
    state.transactions.push({
        id: 't_' + Date.now(),
        date: new Date().toISOString().split('T')[0],
        clientId,
        type: 'debt',
        status,
        title: product ? product.name : 'Diseño personalizado',
        qty,
        amount: total,
        note
    });
    saveState();
    closeModal('debtModal');
    renderAll();
    showToast('Diseño registrado');
};

// Abonos
window.openPaymentModal = function(preselectedClientId) {
    if (state.clients.length === 0) {
        showToast('Primero crea un cliente');
        openClientModal();
        return;
    }
    const cSelect = document.getElementById('paymentClientSelect');
    cSelect.innerHTML = state.clients.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('');
    if (preselectedClientId) cSelect.value = preselectedClientId;

    document.getElementById('paymentAmount').value = '';
    document.getElementById('paymentModal').classList.remove('hidden');
};

window.savePayment = function(e) {
    e.preventDefault();
    const clientId = document.getElementById('paymentClientSelect').value;
    const amount = Math.max(0.01, Number(document.getElementById('paymentAmount').value || 0));

    state.transactions.push({
        id: 't_' + Date.now(),
        date: new Date().toISOString().split('T')[0],
        clientId,
        type: 'payment',
        title: 'Abono',
        qty: 1,
        amount,
        note: 'Pago Móvil'
    });
    saveState();
    closeModal('paymentModal');
    renderAll();
    showToast('Abono registrado');
};

// Productos
window.openProductModal = function(id) {
    const p = id ? state.products.find(x => x.id === id) : null;
    document.getElementById('productModalTitle').textContent = p ? 'Editar Servicio' : 'Nuevo Servicio';
    document.getElementById('productIdInput').value = p ? p.id : '';
    document.getElementById('productNameInput').value = p ? p.name : '';
    document.getElementById('productCategoryInput').value = p ? p.category : '';
    document.getElementById('productPriceInput').value = p ? p.price : '';
    document.getElementById('productModal').classList.remove('hidden');
};

window.saveProduct = function(e) {
    e.preventDefault();
    const id = document.getElementById('productIdInput').value;
    const name = document.getElementById('productNameInput').value.trim();
    const category = document.getElementById('productCategoryInput').value.trim() || 'General';
    const price = Math.max(0, Number(document.getElementById('productPriceInput').value || 0));
    if (!name) return;

    if (id) {
        const idx = state.products.findIndex(x => x.id === id);
        if (idx >= 0) state.products[idx] = { id, name, category, price };
    } else {
        state.products.push({ id: 'p_' + Date.now(), name, category, price });
    }
    saveState();
    closeModal('productModal');
    renderProducts();
    showToast('Servicio guardado');
};

window.deleteProduct = function(id) {
    state.products = state.products.filter(x => x.id !== id);
    saveState();
    renderProducts();
    showToast('Servicio eliminado');
};

window.deleteTransaction = function(id) {
    state.transactions = state.transactions.filter(x => x.id !== id);
    saveState();
    renderAll();
    showToast('Movimiento eliminado');
};

// Exportar CSV
window.exportToCSV = function() {
    const clientMap = Object.fromEntries(state.clients.map(c => [c.id, c.name]));
    let csv = 'Fecha,Cliente,Tipo,Concepto / Diseno,Cantidad,Monto USD,Nota / Metodo\n';
    state.transactions.forEach(t => {
        const row = [
            t.date,
            `"${(clientMap[t.clientId] || '').replace(/"/g, '""')}"`,
            t.type === 'debt' ? 'Deuda / Diseno' : 'Abono',
            `"${(t.title || '').replace(/"/g, '""')}"`,
            t.qty || 1,
            Number(t.amount || 0).toFixed(2),
            `"${(t.note || '').replace(/"/g, '""')}"`
        ];
        csv += row.join(',') + '\n';
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `registro_disenos_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('CSV descargado');
};

// Google Sheets Sync
window.saveSheetsUrl = function() {
    state.sheetsUrl = document.getElementById('sheetsUrlInput').value.trim();
    saveState();
    showToast('URL guardada');
};

window.syncWithGoogleSheets = async function() {
    const url = document.getElementById('sheetsUrlInput').value.trim();
    if (!url) {
        showToast('Pega primero la URL de Apps Script');
        return;
    }
    state.sheetsUrl = url;
    saveState();

    const statusEl = document.getElementById('syncStatus');
    const btn = document.getElementById('btnSyncNow');
    statusEl.classList.remove('hidden');
    statusEl.textContent = 'Sincronizando...';
    statusEl.className = 'text-[11px] text-slate-400 text-center';
    btn.disabled = true;

    const clientMap = Object.fromEntries(state.clients.map(c => [c.id, c.name]));
    const payload = {
        transactions: state.transactions.map(t => ({
            date: t.date,
            clientName: clientMap[t.clientId] || 'Desconocido',
            type: t.type,
            title: t.title,
            qty: t.qty || 1,
            amount: t.amount,
            note: t.note || ''
        }))
    };

    try {
        await fetch(url, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        statusEl.textContent = 'Sincronización enviada a Google Sheets ✔';
        statusEl.className = 'text-[11px] text-emerald-400 text-center';
        showToast('Sincronizado con Sheets');
    } catch (err) {
        statusEl.textContent = 'Error al conectar. Revisa la URL o tu conexión.';
        statusEl.className = 'text-[11px] text-rose-400 text-center';
    } finally {
        btn.disabled = false;
    }
};

window.copyAppsScript = function() {
    const textarea = document.getElementById('appsScriptCode');
    textarea.select();
    try {
        document.execCommand('copy');
        showToast('Código copiado');
    } catch (e) {
        showToast('Selecciona y copia el código manualmente');
    }
};

document.addEventListener('DOMContentLoaded', function() {
    const confirmBtn = document.getElementById('confirmDeleteActionBtn');
    if (confirmBtn) confirmBtn.addEventListener('click', confirmDeleteAction);

    loadState();
    renderAll();
});

if ('serviceWorker' in navigator) {
    window.addEventListener('load', function() {
        navigator.serviceWorker.register('./sw.js').catch(function() {});
    });
}
