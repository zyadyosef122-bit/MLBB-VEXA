'use strict';

function normalizeWhatsAppNumber(value) {
    let number = String(value || '').replace(/\D/g, '');

    if (/^01[0125]\d{8}$/.test(number)) {
        number = '20' + number.slice(1);
    }

    if (!/^\d{8,15}$/.test(number)) {
        return null;
    }

    return number;
}

function createOrderWhatsAppLink(order) {
    if (!order || typeof order !== 'object') {
        throw new Error('INVALID_ORDER');
    }

    const recipient = normalizeWhatsAppNumber(
        process.env.VEXA_WHATSAPP_NUMBER
    );

    if (!recipient) return null;

    const orderNumber = order.order_number || `#${order.id}`;
    const product =
        order.product_name ||
        order.product_name_snapshot ||
        'غير محدد';

    const playerId = order.player_id || 'غير محدد';
    const zoneId = order.zone_id || 'غير محدد';
    const amount = order.amount ?? 'غير محدد';

    const payment =
        order.payment_method ||
        order.payment_method_name_snapshot ||
        'غير محدد';

    const message = [
        'طلب جديد من VEXA STORE',
        '',
        `رقم الطلب: ${orderNumber}`,
        `الباقة: ${product}`,
        `المبلغ: ${amount} ${order.currency || 'EGP'}`,
        '',
        `Player ID: ${playerId}`,
        `Zone ID: ${zoneId}`,
        '',
        `وسيلة الدفع: ${payment}`,
        '',
        'سيتم إرفاق صورة التحويل يدويًا.',
        'يرجى التحقق من وصول المبلغ قبل تأكيد الدفع.',
        '',
        'VEXA STORE'
    ].join('\n');

    return `https://wa.me/${recipient}?text=${encodeURIComponent(message)}`;
}

module.exports = {
    normalizeWhatsAppNumber,
    createOrderWhatsAppLink
};
