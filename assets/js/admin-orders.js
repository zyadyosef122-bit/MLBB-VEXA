'use strict';

(() => {
    const API = 'http://127.0.0.1:3001/api';

    const panel = document.getElementById('adminPanel');
    const list = document.getElementById('adminOrdersList');
    const message = document.getElementById('adminOrdersMessage');
    const refresh = document.getElementById('refreshAdminOrders');
    const search = document.getElementById('adminOrderSearch');
    const filter = document.getElementById('adminOrderFilter');

    if (!panel || !list) return;

    let allOrders = [];

    const labels = {
        pending: 'قيد الانتظار',
        awaiting_payment: 'بانتظار الدفع',
        paid: 'تم تأكيد الدفع',
        processing: 'قيد التنفيذ',
        completed: 'مكتمل',
        failed: 'فشل',
        cancelled: 'ملغي',
        refunded: 'مسترد'
    };

    const transitions = {
        awaiting_payment: ['paid', 'failed', 'cancelled'],
        paid: ['processing', 'refunded', 'failed'],
        processing: ['completed', 'refunded', 'failed']
    };

    async function request(path, options = {}) {
        const response = await fetch(API + path, {
            credentials: 'include',
            ...options,
            headers: {
                ...(options.body
                    ? {'Content-Type': 'application/json'}
                    : {}),
                ...options.headers
            }
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok || !data.success) {
            throw new Error(data.error || 'REQUEST_FAILED');
        }

        return data;
    }

    function node(tag, className, value) {
        const item = document.createElement(tag);
        if (className) item.className = className;
        if (value !== undefined) item.textContent = value;
        return item;
    }

    function showMessage(value, error = false) {
        if (!message) return;
        message.textContent = value;
        message.dataset.type = error ? 'error' : 'success';
    }

    function updateStats(orders) {
        const counts = {
            total: orders.length,
            pending: orders.filter(o =>
                o.status === 'awaiting_payment' ||
                o.status === 'pending'
            ).length,
            processing: orders.filter(o =>
                o.status === 'processing'
            ).length,
            completed: orders.filter(o =>
                o.status === 'completed'
            ).length
        };

        const values = {
            statTotal: counts.total,
            statPending: counts.pending,
            statProcessing: counts.processing,
            statCompleted: counts.completed
        };

        Object.entries(values).forEach(([id, value]) => {
            const target = document.getElementById(id);
            if (target) target.textContent = String(value);
        });
    }

    function addField(card, label, value) {
        const row = node('p', 'admin-order-field');
        row.appendChild(node('strong', '', label + ': '));
        row.appendChild(document.createTextNode(
            value === null || value === undefined || value === ''
                ? 'غير متوفر'
                : String(value)
        ));
        card.appendChild(row);
    }

    function renderOrder(order) {
        const card = node('article', 'admin-order-card');

        card.appendChild(node(
            'h4',
            '',
            order.order_number || `طلب #${order.id}`
        ));

        addField(card, 'العميل',
            order.email || order.customer_email || order.user_email);
        addField(card, 'الباقة',
            order.product_name_snapshot || order.product_name);
        addField(card, 'المبلغ',
            `${order.amount ?? 'غير محدد'} ${order.currency || 'EGP'}`);
        addField(card, 'Player ID', order.player_id);
        addField(card, 'Zone ID', order.zone_id);
        addField(card, 'وسيلة الدفع',
            order.payment_method_name_snapshot || order.payment_method);
        addField(card, 'الحالة', labels[order.status] || order.status);
        addField(card, 'التاريخ', order.created_at);

        const actions = node('div', 'admin-order-actions');
        const allowed = transitions[order.status] || [];

        if (allowed.length) {
            const select = node('select', 'admin-order-status');
            select.setAttribute('aria-label', 'الحالة الجديدة');

            allowed.forEach(status => {
                const option = node('option', '', labels[status]);
                option.value = status;
                select.appendChild(option);
            });

            const note = node('input', 'admin-order-note');
            note.type = 'text';
            note.maxLength = 250;
            note.placeholder = 'ملاحظة اختيارية';

            const button = node('button', 'primary-button', 'حفظ الحالة');
            button.type = 'button';

            button.addEventListener('click', async () => {
                if (!window.confirm(
                    `تأكيد تغيير حالة الطلب إلى: ${labels[select.value]}؟`
                )) return;

                button.disabled = true;

                try {
                    await request(
                        `/orders/admin/${encodeURIComponent(order.id)}/status`,
                        {
                            method: 'PATCH',
                            body: JSON.stringify({
                                status: select.value,
                                note: note.value.trim()
                            })
                        }
                    );

                    showMessage('تم تحديث حالة الطلب.');
                    await loadOrders();
                } catch (error) {
                    showMessage(error.message, true);
                    button.disabled = false;
                }
            });

            actions.append(select, note, button);
        } else {
            actions.appendChild(node(
                'span',
                'admin-order-terminal',
                'لا توجد انتقالات متاحة'
            ));
        }

        card.appendChild(actions);
        return card;
    }

    function renderOrders() {
        const query = (search?.value || '').trim().toLowerCase();
        const status = filter?.value || 'all';

        const filtered = allOrders.filter(order => {
            const matchesStatus =
                status === 'all' || order.status === status;

            const searchable = [
                order.order_number,
                order.id,
                order.email,
                order.customer_email,
                order.user_email,
                order.player_id,
                order.zone_id,
                order.product_name_snapshot,
                order.product_name
            ].filter(Boolean).join(' ').toLowerCase();

            return matchesStatus && searchable.includes(query);
        });

        list.replaceChildren();

        if (!filtered.length) {
            list.textContent = 'لا توجد طلبات مطابقة.';
            return;
        }

        filtered.forEach(order => {
            list.appendChild(renderOrder(order));
        });
    }

    async function loadOrders() {
        list.textContent = 'جارٍ تحميل الطلبات...';

        try {
            const data = await request('/orders/admin/all');
            allOrders = Array.isArray(data.orders) ? data.orders : [];

            updateStats(allOrders);
            renderOrders();

            showMessage(`تم تحميل ${allOrders.length} طلب.`);
        } catch (error) {
            list.textContent = 'تعذر تحميل الطلبات.';
            showMessage(error.message, true);
        }
    }

    refresh?.addEventListener('click', loadOrders);
    search?.addEventListener('input', renderOrders);
    filter?.addEventListener('change', renderOrders);

    const observer = new MutationObserver(() => {
        if (!panel.hidden) loadOrders();
    });

    observer.observe(panel, {
        attributes: true,
        attributeFilter: ['hidden']
    });

    if (!panel.hidden) loadOrders();
})();
