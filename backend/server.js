require('dotenv').config();

const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');

const authRoutes = require('./routes/auth.routes');
const orderRoutes = require('./routes/order.routes');
const productRoutes = require('./routes/product.routes');
const paymentMethodRoutes = require('./routes/payment-method.routes');
const communityRoutes = require('./routes/community.routes');
const eventRoutes = require('./routes/event.routes');
const profileRoutes = require('./routes/profile.routes');
const adminRoutes = require('./routes/admin.routes');
const mediationRoutes = require('./routes/mediation.routes');

const app = express();

const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '0.0.0.0';
const FRONTEND_DIR = path.join(__dirname, '..');

const DATA_DIR = process.env.ABYSS_DATA_DIR
    ? path.resolve(process.env.ABYSS_DATA_DIR)
    : path.join(__dirname, 'storage');

const ALLOWED_ORIGINS = new Set([
    'http://127.0.0.1:8080',
    'http://localhost:8080'
]);

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
    const origin = req.headers.origin;
    const requestOrigin = `${req.protocol}://${req.get('host')}`;
    const configuredOrigin = process.env.APP_ORIGIN;

    const allowed = !origin ||
        ALLOWED_ORIGINS.has(origin) ||
        origin === requestOrigin ||
        (configuredOrigin && origin === configuredOrigin);

    if (!allowed) {
        return res.status(403).json({
            success: false,
            error: 'ORIGIN_NOT_ALLOWED'
        });
    }

    if (origin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.setHeader('Vary', 'Origin');
    }

    if (req.method === 'OPTIONS') {
        return res.sendStatus(204);
    }

    next();
});

app.use(express.json({ limit: '8kb' }));
app.use(cookieParser());

app.use(
    '/uploads/community',
    express.static(path.join(DATA_DIR, 'community'))
);

app.use(
    '/uploads/avatars',
    express.static(path.join(DATA_DIR, 'avatars'))
);

app.use('/assets', express.static(path.join(FRONTEND_DIR, 'assets')));

app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        platform: 'ABYSS STORE',
        status: 'online',
        version: '1.0.0'
    });
});

app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/products', productRoutes);
app.use('/api/payment-methods', paymentMethodRoutes);
app.use('/api/community', communityRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/mediation', mediationRoutes);

const publicPages = [
    'index.html',
    'hero.html',
    'account.html',
    'profile.html',
    'edit-profile.html',
    'community.html',
    'create-post.html',
    'post.html',
    'members.html',
    'admin.html',
    'mediation-admin.html',
    'store.html'
];

app.get('/', (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

for (const page of publicPages) {
    app.get('/' + page, (req, res) => {
        res.sendFile(path.join(FRONTEND_DIR, page));
    });
}

app.get('/robots.txt', (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, 'robots.txt'));
});

app.get('/sitemap.xml', (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, 'sitemap.xml'));
});

app.use('/api', (req, res) => {
    res.status(404).json({
        success: false,
        error: 'API_ROUTE_NOT_FOUND'
    });
});

app.listen(PORT, HOST, () => {
    console.log('ABYSS STORE API ONLINE');
    console.log(`Address: http://${HOST}:${PORT}`);
    console.log(
        'WhatsApp: ' +
        (process.env.VEXA_WHATSAPP_NUMBER ? 'CONFIGURED' : 'NOT CONFIGURED')
    );
});
