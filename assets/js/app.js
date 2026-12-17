const menuButton = document.getElementById('menuButton');
const navigation = document.querySelector('.navigation');

if (menuButton && navigation) {
    menuButton.addEventListener('click', () => {
        navigation.classList.toggle('active');
    });

    navigation.querySelectorAll('a').forEach(link => {
        link.addEventListener('click', () => {
            navigation.classList.remove('active');
        });
    });
}

const heroSearch = document.getElementById('heroSearch');
const heroFilters = document.getElementById('heroFilters');
const heroesGrid = document.getElementById('heroesGrid');
const heroResultsCount = document.getElementById('heroResultsCount');
const clearHeroFilters = document.getElementById('clearHeroFilters');

let selectedRole = 'all';
let heroData = [];

function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

function renderHeroes() {
    if (!heroesGrid) return;

    const searchText = heroSearch
        ? heroSearch.value.trim().toLowerCase()
        : '';

    const filtered = heroData.filter(hero => {
        const name = (hero.name || '').toLowerCase();
        const id = (hero.id || '').toLowerCase();
        const roles = hero.roles || [hero.role || 'Other'];
        const searchableText = [
            name,
            id,
            ...roles.map(role => String(role).toLowerCase())
        ].join(' ');

        const matchesSearch = searchableText.includes(searchText);

        const matchesRole =
            selectedRole === 'all' || roles.includes(selectedRole);

        return matchesSearch && matchesRole;
    });

    if (heroResultsCount) {
        heroResultsCount.textContent =
            `عرض ${filtered.length} من ${heroData.length} بطل`;
    }

    heroesGrid.replaceChildren();

    if (!filtered.length) {
        heroesGrid.append(
            createElement('div', 'no-heroes', 'لا توجد أبطال مطابقة للبحث.')
        );
        return;
    }

    const fragment = document.createDocumentFragment();

    filtered.forEach(hero => {
        const card = createElement('a', 'hero-card');
        card.href = `hero.html?id=${encodeURIComponent(hero.id)}`;
        card.setAttribute('aria-label', `تفاصيل ${hero.name}`);

        const img = document.createElement('img');
        img.className = 'hero-card-image';
        img.src = hero.image || '';
        img.alt = hero.name || 'Hero';
        img.loading = 'lazy';

        img.addEventListener('error', () => {
            img.classList.add('image-unavailable');
            img.alt = 'الصورة غير متاحة';
        });

        const info = createElement('div', 'hero-card-info');
        info.append(createElement('h3', '', hero.name || 'Unknown'));

        const roles = hero.roles || [hero.role || 'Other'];
        info.append(
            createElement('span', 'hero-card-role', roles.join(' / '))
        );

        const description =
            hero.description || hero.title || 'تفاصيل البطل ومهاراته';

        info.append(createElement('p', '', description));

        const details = createElement('span', 'hero-card-link', 'عرض التفاصيل ←');
        info.append(details);

        card.append(img, info);
        fragment.append(card);
    });

    heroesGrid.append(fragment);
}

if (heroSearch) {
    heroSearch.addEventListener('input', renderHeroes);
}

if (clearHeroFilters) {
    clearHeroFilters.addEventListener('click', () => {
        if (heroSearch) heroSearch.value = '';

        selectedRole = 'all';

        if (heroFilters) {
            heroFilters.querySelectorAll('.filter-button').forEach(button => {
                button.classList.toggle(
                    'active',
                    button.dataset.role === 'all'
                );
            });
        }

        renderHeroes();
    });
}

if (heroFilters) {
    heroFilters.addEventListener('click', event => {
        const button = event.target.closest('[data-role]');
        if (!button) return;

        selectedRole = button.dataset.role;

        heroFilters.querySelectorAll('.filter-button').forEach(item => {
            item.classList.toggle('active', item === button);
        });

        renderHeroes();
    });
}

async function loadHeroDatabase() {
    if (!heroesGrid) return;

    try {
        const response = await fetch('assets/data/heroes.generated.json');

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
            throw new Error('Invalid hero database');
        }

        heroData = data;
        renderHeroes();

        console.log('VEXA HERO DATABASE:', heroData.length);
    } catch (error) {
        console.error('HERO DATABASE ERROR:', error);
        heroesGrid.textContent =
            'تعذر تحميل الموسوعة. تأكد من تشغيل الموقع.';
    }
}

loadHeroDatabase();
console.log('VEXA STORE INITIALIZED');


/* VEXA TIER LIST SYSTEM */

const tierResults = document.getElementById('tierListResults');
const tierStatus = document.getElementById('tierStatus');
const tierSearch = document.getElementById('tierSearch');
const tierFilters = document.getElementById('tierFilters');
const tierSort = document.getElementById('tierSort');

let tierHeroes = [];
let tierHeroDatabase = [];
let selectedTier = 'all';

function renderTierList() {
    if (!tierResults) return;

    const query = tierSearch
        ? tierSearch.value.trim().toLowerCase()
        : '';

    const sortBy = tierSort ? tierSort.value : 'score';

    let filtered = tierHeroes.filter(hero => {
        const matchesSearch =
            (hero.name || '').toLowerCase().includes(query) ||
            (hero.slug || '').toLowerCase().includes(query);

        const matchesTier =
            selectedTier === 'all' ||
            (selectedTier === 'unranked'
                ? false
                : hero.tier === selectedTier);

        return matchesSearch && matchesTier;
    });

    if (sortBy === 'name') {
        filtered.sort((a, b) => a.name.localeCompare(b.name));
    } else {
        filtered.sort((a, b) =>
            (Number(b[sortBy]) || 0) - (Number(a[sortBy]) || 0)
        );
    }

    if (selectedTier === 'unranked') {
        const rankedSlugs = new Set(
            tierHeroes.map(hero => hero.slug)
        );

        const unranked = tierHeroDatabase
            .filter(hero => !rankedSlugs.has(hero.id))
            .map(hero => ({
                slug: hero.id,
                name: hero.name,
                tier: 'غير مصنف',
                unranked: true
            }))
            .filter(hero =>
                hero.name.toLowerCase().includes(query) ||
                hero.slug.toLowerCase().includes(query)
            );

        filtered = unranked;
    }

    tierResults.replaceChildren();

    if (!filtered.length) {
        tierResults.textContent = 'لا توجد نتائج مطابقة.';
        return;
    }

    const fragment = document.createDocumentFragment();

    filtered.forEach(hero => {
        const databaseHero = tierHeroDatabase.find(
            item => item.id === hero.slug
        );

        const card = createElement('a', 'tier-hero-card');
        card.href = databaseHero
            ? `hero.html?id=${encodeURIComponent(databaseHero.id)}`
            : '#';

        const image = document.createElement('img');
        image.className = 'tier-hero-image';
        image.src = databaseHero ? databaseHero.image : '';
        image.alt = hero.name;
        image.loading = 'lazy';

        image.addEventListener('error', () => {
            image.classList.add('image-unavailable');
        });

        const content = createElement('div', 'tier-hero-content');
        const header = createElement('div', 'tier-hero-header');

        header.append(
            createElement('strong', 'tier-hero-name', hero.name),
            createElement(
                'span',
                `tier-badge ${hero.unranked ? 'tier-unranked' : 'tier-' + hero.tier.replace('+', 'plus')}`,
                hero.tier
            )
        );

        content.append(header);

        if (!hero.unranked) {
            const stats = createElement('div', 'tier-hero-stats');

            [
                ['Win Rate', hero.winRate],
                ['Ban Rate', hero.banRate],
                ['Pick Rate', hero.pickRate]
            ].forEach(([label, value]) => {
                const stat = createElement('div', 'tier-stat');
                stat.append(
                    createElement('span', '', label),
                    createElement(
                        'strong',
                        '',
                        typeof value === 'number'
                            ? value.toFixed(2) + '%'
                            : '--'
                    )
                );
                stats.append(stat);
            });

            content.append(stats);

            if (hero.lowSample) {
                content.append(
                    createElement(
                        'small',
                        'tier-low-sample',
                        '⚠ عينة إحصائية منخفضة'
                    )
                );
            }
        } else {
            content.append(
                createElement(
                    'small',
                    'tier-low-sample',
                    'لا توجد إحصائيات متاحة لهذا البطل.'
                )
            );
        }

        card.append(image, content);
        fragment.append(card);
    });

    tierResults.append(fragment);

    if (tierStatus) {
        tierStatus.textContent =
            `عرض ${filtered.length} بطل`;
    }
}

async function loadTierDatabase() {
    if (!tierResults) return;

    try {
        const [rankingResponse, heroesResponse] = await Promise.all([
            fetch('assets/data/rankings.json'),
            fetch('assets/data/heroes.generated.json')
        ]);

        if (!rankingResponse.ok || !heroesResponse.ok) {
            throw new Error('Database request failed');
        }

        const rankingPayload = await rankingResponse.json();
        const heroes = await heroesResponse.json();

        tierHeroes = rankingPayload.data.heroes;
        tierHeroDatabase = heroes;

        const updated = document.getElementById('tierUpdated');
        const total = document.getElementById('tierTotal');
        const source = document.getElementById('tierSource');

        if (updated) {
            updated.textContent = new Date(
                rankingPayload.data.measuredAt
            ).toLocaleString('ar-EG');
        }

        if (total) {
            total.textContent = tierHeroes.length;
        }

        if (source && rankingPayload.source) {
            source.textContent = rankingPayload.source.name;
        }

        if (tierStatus) {
            tierStatus.textContent = 'تم تحميل بيانات Meta بنجاح.';
        }

        renderTierList();

        console.log('VEXA TIER LIST:', tierHeroes.length);

    } catch (error) {
        console.error('TIER LIST ERROR:', error);

        if (tierStatus) {
            tierStatus.textContent =
                'تعذر تحميل بيانات Meta. تأكد من تشغيل الموقع.';
        }
    }
}

if (tierSearch) {
    tierSearch.addEventListener('input', renderTierList);
}

if (tierSort) {
    tierSort.addEventListener('change', renderTierList);
}

if (tierFilters) {
    tierFilters.addEventListener('click', event => {
        const button = event.target.closest('[data-tier]');
        if (!button) return;

        selectedTier = button.dataset.tier;

        tierFilters.querySelectorAll('.tier-filter').forEach(item => {
            item.classList.toggle('active', item === button);
        });

        renderTierList();
    });
}

loadTierDatabase();


/* VEXA ROLE & LANE RANKINGS */

const roleRankingState = {
    category: 'roles',
    selected: 'Tank',
    heroes: [],
    rankings: [],
    categories: {
        roles: ['Tank', 'Fighter', 'Assassin', 'Mage', 'Marksman', 'Support'],
        lanes: ['Jungle', 'Exp', 'Mid', 'Gold', 'Roam']
    }
};

const roleRankingLabels = {
    Tank: 'تانك',
    Fighter: 'فايتر',
    Assassin: 'أسايسن',
    Mage: 'ماج',
    Marksman: 'ماركسمان',
    Support: 'دعم',
    Jungle: 'جانجل',
    Exp: 'EXP Lane',
    Mid: 'Mid Lane',
    Gold: 'Gold Lane',
    Roam: 'Roam'
};

async function loadRoleRankings() {
    const status = document.getElementById('roleRankingStatus');

    if (!document.getElementById('roleRankingList')) return;

    try {
        const [heroesResponse, rankingsResponse] = await Promise.all([
            fetch('assets/data/heroes.generated.json'),
            fetch('assets/data/rankings.json')
        ]);

        if (!heroesResponse.ok || !rankingsResponse.ok) {
            throw new Error('Database unavailable');
        }

        roleRankingState.heroes = await heroesResponse.json();

        const payload = await rankingsResponse.json();
        roleRankingState.rankings = payload.data.heroes;

        renderRoleRankingFilters();
        renderRoleRanking();

        console.log(
            'ROLE RANKINGS LOADED:',
            roleRankingState.heroes.length,
            roleRankingState.rankings.length
        );

    } catch (error) {
        console.error('ROLE RANKINGS ERROR:', error);

        if (status) {
            status.textContent = 'تعذر تحميل تصنيفات الأبطال.';
        }
    }
}

function renderRoleRankingFilters() {
    const container = document.getElementById('roleRankingFilters');
    if (!container) return;

    container.replaceChildren();

    roleRankingState.categories[roleRankingState.category]
        .forEach(category => {
            const button = document.createElement('button');

            button.type = 'button';
            button.className = 'role-ranking-filter';
            button.classList.toggle(
                'active',
                category === roleRankingState.selected
            );

            button.textContent =
                roleRankingLabels[category] || category;

            button.addEventListener('click', () => {
                roleRankingState.selected = category;

                renderRoleRankingFilters();
                renderRoleRanking();
            });

            container.append(button);
        });
}

function renderRoleRanking() {
    const {
        category,
        selected,
        heroes,
        rankings
    } = roleRankingState;

    const bestContainer = document.getElementById('roleRankingBest');
    const listContainer = document.getElementById('roleRankingList');
    const count = document.getElementById('roleRankingCount');
    const status = document.getElementById('roleRankingStatus');

    if (!bestContainer || !listContainer) return;

    const rankMap = new Map(
        rankings.map(item => [item.slug, item])
    );

    const field = category === 'roles' ? 'roles' : 'lanes';

    const members = heroes
        .filter(hero => (hero[field] || []).includes(selected))
        .map(hero => ({
            ...hero,
            ranking: rankMap.get(hero.id) || null
        }))
        .sort((a, b) => {
            const scoreA = a.ranking
                ? Number(a.ranking.score) || 0
                : -1;

            const scoreB = b.ranking
                ? Number(b.ranking.score) || 0
                : -1;

            return scoreB - scoreA;
        });

    const best = members.find(hero => hero.ranking);

    bestContainer.replaceChildren();
    listContainer.replaceChildren();

    if (status) {
        status.textContent =
            `تصنيف ${roleRankingLabels[selected] || selected}`;
    }

    if (count) {
        count.textContent = `${members.length} بطل`;
    }

    if (best) {
        const card = document.createElement('a');
        card.className = 'role-best-card';
        card.href = `hero.html?id=${encodeURIComponent(best.id)}`;

        const image = document.createElement('img');
        image.src = best.image;
        image.alt = best.name;
        image.loading = 'lazy';

        const content = document.createElement('div');
        content.className = 'role-best-content';

        const label = document.createElement('span');
        label.className = 'role-best-label';
        label.textContent = 'BEST HERO';

        const name = document.createElement('h3');
        name.textContent = best.name;

        const tier = document.createElement('strong');
        tier.className = 'role-best-tier';
        tier.textContent = best.ranking.tier;

        const score = document.createElement('p');
        score.textContent = `Score: ${best.ranking.score}`;

        const winRate = document.createElement('p');
        winRate.textContent =
            `Win Rate: ${Number(best.ranking.winRate).toFixed(2)}%`;

        content.append(label, name, tier, score, winRate);

        if (best.ranking.lowSample) {
            const warning = document.createElement('small');
            warning.textContent = '⚠ عينة إحصائية منخفضة';
            content.append(warning);
        }

        card.append(image, content);
        bestContainer.append(card);
    } else {
        bestContainer.textContent = 'لا توجد بيانات تصنيف متاحة.';
    }

    members.forEach((hero, index) => {
        const card = document.createElement('a');

        card.className = 'role-ranking-card';
        card.href = `hero.html?id=${encodeURIComponent(hero.id)}`;

        const number = document.createElement('span');
        number.className = 'role-ranking-number';
        number.textContent = `#${index + 1}`;

        const image = document.createElement('img');
        image.src = hero.image;
        image.alt = hero.name;
        image.loading = 'lazy';

        const name = document.createElement('strong');
        name.textContent = hero.name;

        const stats = document.createElement('span');
        stats.className = 'role-ranking-stats';

        if (hero.ranking) {
            stats.textContent =
                `${hero.ranking.tier} • Score ${hero.ranking.score} • WR ${Number(hero.ranking.winRate).toFixed(2)}%`;
        } else {
            stats.textContent = 'غير مصنف - لا توجد إحصائيات';
        }

        card.append(number, image, name, stats);
        listContainer.append(card);
    });
}

document.querySelectorAll('.role-tab').forEach(button => {
    button.addEventListener('click', () => {
        roleRankingState.category = button.dataset.category;

        roleRankingState.selected =
            roleRankingState.category === 'roles' ? 'Tank' : 'Jungle';

        document.querySelectorAll('.role-tab').forEach(tab => {
            tab.classList.toggle('active', tab === button);
        });

        renderRoleRankingFilters();
        renderRoleRanking();
    });
});

loadRoleRankings();

