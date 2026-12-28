(() => {
    'use strict';

    const API = 'http://127.0.0.1:3001/api/payment-methods';

    const METHODS = [
        {
            code: 'vodafone_cash',
            name: 'Vodafone Cash',
            order: 1
        },
        {
            code: 'instapay',
            name: 'InstaPay',
            order: 2
        }
    ];

    function element(tag, attrs = {}, content = '') {
        const node = document.createElement(tag);

        for (const [key, value] of Object.entries(attrs)) {
            if (key === 'className') {
                node.className = value;
            } else {
                node.setAttribute(key, value);
            }
        }

        if (content) node.textContent = content;
        return node;
    }

    function createPanel() {
        const admin = document.getElementById('adminPanel');
        if (!admin || document.getElementById('adminPaymentSettings')) {
            return;
        }

        const section = element('section', {
            id: 'adminPaymentSettings'
        });

        section.style.cssText = `
            margin-top:24px;
            padding:18px;
            border:1px solid #51358a;
            border-radius:16px;
            background:#151020;
            color:#fff;
            direction:rtl;
        `;

        const heading = element('h3', {}, 'إدارة وسائل الدفع');
        heading.style.cssText = 'margin:0 0 8px;font-size:20px';

        const description = element(
            'p',
            {},
            'إعداد بيانات التحويل والتعليمات. حفظ الإعدادات لا يفعّل استقبال الأموال.'
        );
        description.style.cssText =
            'color:#b9aecb;font-size:13px;line-height:1.8';

        const status = element('p', {
            id: 'paymentAdminStatus',
            role: 'status'
        }, 'جاري تحميل إعدادات الدفع...');
        status.style.cssText = 'font-size:13px;color:#c9a8ff';

        const cards = element('div', {
            id: 'paymentAdminCards'
        });

        section.append(heading, description, status, cards);
        admin.appendChild(section);

        return { section, status, cards };
    }

    function createMethodCard(method, saved) {
        const card = element('div');
        card.style.cssText = `
            margin-top:14px;
            padding:15px;
            border:1px solid #403052;
            border-radius:13px;
            background:#1d1729;
        `;

        const title = element('h4', {}, method.name);
        title.style.cssText = 'margin:0 0 12px;font-size:17px';

        const state = element(
            'p',
            {},
            saved?.active ? 'الحالة: مفعّل' : 'الحالة: غير مفعّل'
        );
        state.style.cssText = 'font-size:12px;color:#d4baff';

        const configured = element(
            'p',
            {},
            saved?.details_configured
                ? 'بيانات التحويل محفوظة. أدخل البيانات مجددًا عند التحديث.'
                : 'لم يتم إعداد بيانات التحويل بعد.'
        );
        configured.style.cssText =
            'font-size:12px;color:#b9aecb';

        const numberLabel = element(
            'label',
            {},
            method.code === 'vodafone_cash'
                ? 'رقم المحفظة'
                : 'بيانات InstaPay'
        );
        numberLabel.style.cssText =
            'display:block;margin:12px 0 6px;font-size:13px';

        const details = element('input', {
            type: 'text',
            maxlength: '200',
            autocomplete: 'off',
            spellcheck: 'false',
            placeholder: 'أدخل البيانات محليًا هنا'
        });
        details.style.cssText = `
            width:100%;
            box-sizing:border-box;
            padding:12px;
            border:1px solid #62458c;
            border-radius:9px;
            background:#100c18;
            color:white;
            font-size:15px;
        `;

        const instructionsLabel = element(
            'label',
            {},
            'تعليمات التحويل للعميل'
        );
        instructionsLabel.style.cssText =
            'display:block;margin:12px 0 6px;font-size:13px';

        const instructions = element('textarea', {
            maxlength: '500',
            rows: '3'
        });
        instructions.value =
            'حوّل قيمة الطلب إلى وسيلة الدفع الموضحة، ثم أرسل صورة التحويل مع رقم الطلب عبر واتساب. لا يُعتمد الدفع إلا بعد التحقق من وصول المبلغ.';
        instructions.style.cssText = `
            width:100%;
            box-sizing:border-box;
            padding:12px;
            border:1px solid #62458c;
            border-radius:9px;
            background:#100c18;
            color:white;
            font-size:14px;
            resize:vertical;
        `;

        const save = element(
            'button',
            { type: 'button' },
            'حفظ الإعدادات'
        );
        save.style.cssText = `
            margin-top:13px;
            width:100%;
            padding:12px;
            border:0;
            border-radius:9px;
            background:#7542c5;
            color:white;
            font-weight:bold;
            font-size:14px;
        `;

        const message = element('p');
        message.style.cssText =
            'font-size:12px;line-height:1.7;margin-bottom:0';

        save.addEventListener('click', async () => {
            const paymentDetails = details.value.trim();
            const instructionText = instructions.value.trim();

            if (!paymentDetails) {
                message.textContent = 'أدخل بيانات التحويل أولًا.';
                message.style.color = '#ffb6b6';
                return;
            }

            if (paymentDetails.length > 200 ||
                instructionText.length > 500) {
                message.textContent = 'تجاوزت البيانات الحد المسموح.';
                message.style.color = '#ffb6b6';
                return;
            }

            save.disabled = true;
            save.textContent = 'جاري الحفظ...';
            message.textContent = '';

            try {
                const response = await fetch(
                    `${API}/${encodeURIComponent(method.code)}`,
                    {
                        method: 'PATCH',
                        credentials: 'include',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            payment_details: paymentDetails,
                            instructions: instructionText,
                            sort_order: method.order
                        })
                    }
                );

                const result = await response.json();

                if (!response.ok || !result.success) {
                    throw new Error(
                        result.error || 'PAYMENT_SAVE_FAILED'
                    );
                }

                details.value = '';

                message.textContent =
                    'تم حفظ الإعدادات. وسيلة الدفع ما زالت غير مفعّلة.';
                message.style.color = '#9be7b0';

                state.textContent = 'الحالة: غير مفعّل';
                configured.textContent =
                    'بيانات التحويل محفوظة.';

            } catch (error) {
                message.textContent =
                    error.message === 'Failed to fetch'
                        ? 'تعذر الاتصال بالخادم. تأكد من تشغيل Backend.'
                        : 'تعذر الحفظ: ' + error.message;

                message.style.color = '#ffb6b6';
            } finally {
                save.disabled = false;
                save.textContent = 'حفظ الإعدادات';
            }
        });

        card.append(
            title,
            state,
            configured,
            numberLabel,
            details,
            instructionsLabel,
            instructions,
            save,
            message
        );

        return card;
    }

    async function loadMethods(ui) {
        ui.status.textContent = 'جاري تحميل وسائل الدفع...';

        try {
            const response = await fetch(`${API}/admin/all`, {
                credentials: 'include'
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(
                    result.error || 'PAYMENT_METHODS_FETCH_FAILED'
                );
            }

            ui.cards.replaceChildren();

            for (const method of METHODS) {
                const saved = result.methods.find(
                    item => item.code === method.code
                );

                ui.cards.appendChild(
                    createMethodCard(method, saved)
                );
            }

            ui.status.textContent =
                'تم تحميل وسائل الدفع. استقبال الأموال غير مفعّل.';
        } catch (error) {
            ui.status.textContent =
                'تعذر تحميل الإعدادات. تأكد من تسجيل دخول المسؤول وتشغيل الخادم.';
        }
    }

    function init() {
        const admin = document.getElementById('adminPanel');
        if (!admin) return;

        const ui = createPanel();
        if (!ui) return;

        let loaded = false;

        const checkAdmin = () => {
            const visible = !admin.hidden &&
                getComputedStyle(admin).display !== 'none';

            if (visible && !loaded) {
                loaded = true;
                loadMethods(ui);
            }
        };

        new MutationObserver(checkAdmin).observe(admin, {
            attributes: true,
            attributeFilter: ['hidden', 'style', 'class']
        });

        checkAdmin();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
