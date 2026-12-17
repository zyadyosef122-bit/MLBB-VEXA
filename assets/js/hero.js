const detailsRoot = document.getElementById('heroDetails');

const menuButton = document.getElementById('menuButton');
const navigation = document.querySelector('.navigation');

if (menuButton && navigation) {
    menuButton.addEventListener('click', () => {
        navigation.classList.toggle('active');
    });
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function section(title, className = 'detail-section') {
    const box = el('section', className);
    box.append(el('h2', 'detail-section-title', title));
    return box;
}

function updateHeroSEO(hero, seoDescription) {
    const description = seoDescription ||
        `${hero.name} - معلومات ومهارات ${hero.name} في موسوعة VEXA STORE للعبة Mobile Legends.`;

    document.title = `${hero.name} | Mobile Legends | VEXA STORE`;

    let meta = document.querySelector('meta[name="description"]');

    if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'description';
        document.head.append(meta);
    }

    meta.content = description;
}

function addList(box, values, className = 'detail-list') {
    const list = el('ul', className);

    (values || []).forEach(value => {
        list.append(el('li', '', value));
    });

    box.append(list);
}

function renderHero(hero, seo = null) {
    const profile = hero.profile || {};
    const analysis = profile.analysis || {};

    updateHeroSEO(hero, seo?.description_ar);
    detailsRoot.replaceChildren();

    const header = el('section', 'hero-profile-header');

    const image = document.createElement('img');
    image.className = 'hero-profile-image';
    image.src = hero.image || '';
    image.alt = hero.name;
    image.loading = 'eager';

    const info = el('div', 'hero-profile-info');
    info.append(el('span', 'section-label', 'HERO ENCYCLOPEDIA'));
    info.append(el('h1', '', hero.name));

    if (hero.title) {
        info.append(el('p', 'hero-subtitle', hero.title));
    }

    const roles = hero.roles || [hero.role || 'Other'];
    info.append(
        el('div', 'hero-role-tags', roles.join(' • '))
    );

    if (hero.lanes && hero.lanes.length) {
        info.append(
            el('p', 'hero-meta', 'المسارات: ' + hero.lanes.join(' / '))
        );
    }

    if (hero.specialties && hero.specialties.length) {
        info.append(
            el('p', 'hero-meta', 'التخصصات: ' + hero.specialties.join(' / '))
        );
    }

    header.append(image, info);
    detailsRoot.append(header);

    if (analysis.summary || analysis.analysis) {
        const overview = section('نبذة عن البطل');
        if (analysis.summary) {
            overview.append(el('p', 'detail-paragraph', analysis.summary));
        }
        if (analysis.analysis) {
            overview.append(el('p', 'detail-paragraph', analysis.analysis));
        }
        detailsRoot.append(overview);
    }

    const skills = profile.skills || [];

    if (skills.length) {
        const skillSection = section('المهارات');
        const grid = el('div', 'skills-grid');

        skills.forEach((skill, index) => {
            const card = el('article', 'skill-card');
            card.append(
                el('span', 'skill-number', `SKILL ${index + 1}`),
                el('h3', '', skill.name || 'Skill'),
                el('p', '', skill.description || 'لا يوجد وصف متاح.')
            );

            if (skill.cooldown) {
                card.append(
                    el('small', 'skill-meta', 'Cooldown: ' + skill.cooldown.join(' / '))
                );
            }

            if (skill.cost) {
                card.append(
                    el('small', 'skill-meta', 'Cost: ' + skill.cost.join(' / '))
                );
            }

            grid.append(card);
        });

        skillSection.append(grid);
        detailsRoot.append(skillSection);
    }

    if (analysis.strengths && analysis.strengths.length) {
        const strengths = section('مميزات البطل');
        addList(strengths, analysis.strengths);
        detailsRoot.append(strengths);
    }

    if (analysis.weaknesses && analysis.weaknesses.length) {
        const weaknesses = section('نقاط الضعف');
        addList(weaknesses, analysis.weaknesses);
        detailsRoot.append(weaknesses);
    }

    if (analysis.strongAgainst && analysis.strongAgainst.length) {
        const counters = section('أبطال يتفوق عليهم');
        addList(counters, analysis.strongAgainst, 'counter-list');
        detailsRoot.append(counters);
    }

    if (analysis.weakAgainst && analysis.weakAgainst.length) {
        const counters = section('أبطال يشكلون تحديًا له');
        addList(counters, analysis.weakAgainst, 'counter-list');
        detailsRoot.append(counters);
    }

    if (analysis.builds && analysis.builds.length) {
        const buildsSection = section('التجهيزات المقترحة');
        const grid = el('div', 'skills-grid');

        analysis.builds.forEach(build => {
            const card = el('article', 'skill-card');
            card.append(el('h3', '', build.name || 'Build'));

            if (build.context) {
                card.append(el('p', '', build.context));
            }

            if (build.items) {
                card.append(el('h4', '', 'الأدوات'));
                addList(card, build.items);
            }

            if (build.emblem) {
                card.append(el('p', '', 'Emblem: ' + build.emblem));
            }

            if (build.talent) {
                card.append(el('p', '', 'Talent: ' + build.talent));
            }

            if (build.spell) {
                card.append(el('p', '', 'Battle Spell: ' + build.spell));
            }

            grid.append(card);
        });

        buildsSection.append(grid);
        detailsRoot.append(buildsSection);
    }

    const notice = el(
        'p',
        'data-credit',
        'المعلومات مصدرها MLBBDex ومصادر مجتمع اللعبة. قد تختلف البيانات عن آخر تحديث للعبة. صور وشخصيات Mobile Legends مملوكة لأصحاب حقوقها.'
    );

    detailsRoot.append(notice);
}


async function renderCompetitiveData(hero, heroes) {
    const root = el('section', 'detail-section competitive-section');
    root.append(el('h2', 'detail-section-title', 'الكاونترات والبيلد حسب الرتبة'));

    const controls = el('div', 'meta-controls');
    const rankLabel = el('label', 'meta-label', 'رتبة اللاعب');
    const rankSelect = document.createElement('select');
    rankSelect.className = 'meta-select';

    const ranks = [
        ['all', 'كل الرتب'],
        ['epic', 'Epic'],
        ['legend', 'Legend'],
        ['mythic', 'Mythic'],
        ['honor', 'Mythical Honor'],
        ['glory', 'Mythical Glory']
    ];

    ranks.forEach(([value, label]) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        rankSelect.append(option);
    });

    rankLabel.append(rankSelect);
    controls.append(rankLabel);

    const laneLabel = el('label', 'meta-label', 'مسار البيلد');
    const laneSelect = document.createElement('select');
    laneSelect.className = 'meta-select';
    laneLabel.append(laneSelect);
    controls.append(laneLabel);

    root.append(controls);

    const status = el('p', 'meta-status', 'جاري تحميل بيانات الكاونترات والبيلد...');
    root.append(status);

    const countersRoot = el('div', 'meta-results');
    const buildsRoot = el('div', 'meta-results');
    root.append(countersRoot, buildsRoot);
    detailsRoot.append(root);

    let countersData = null;
    let buildsData = null;

    let itemsCatalog = [];
    let emblemsCatalog = [];
    let spellsCatalog = [];

    function findCatalogRecord(records, value) {
        const key = String(value || '').trim().toLowerCase();

        return records.find(record => {
            return [record.name, record.slug, record.role].some(
                candidate => String(candidate || '').trim().toLowerCase() === key
            );
        });
    }

    function addBuildAsset(card, label, name, record) {
        const row = el('div', 'build-special-row');
        const iconBox = el('div', 'build-special-icon');

        if (record && record.image) {
            const image = document.createElement('img');
            image.src = record.image;
            image.alt = name;
            image.loading = 'lazy';
            image.onerror = () => image.remove();
            iconBox.append(image);
        }

        row.append(
            iconBox,
            el('div', 'build-special-info',
                label + ': ' + (name || 'غير متاح')
            )
        );

        card.append(row);
    }

    try {
        const base = `https://mlbbdex.com/api/v1/heroes/${encodeURIComponent(hero.id)}`;

        const [countersResponse, buildsResponse] = await Promise.all([
            fetch(`${base}/counters`),
            fetch(`${base}/builds`)
        ]);

        if (!countersResponse.ok || !buildsResponse.ok) {
            throw new Error('API request failed');
        }

        const [countersJson, buildsJson] = await Promise.all([
            countersResponse.json(),
            buildsResponse.json()
        ]);

        countersData = countersJson.data || {};
        buildsData = buildsJson.data || {};

        try {
            const catalogs = await Promise.all([
                fetch('assets/data/items.json').then(r => {
                    if (!r.ok) throw new Error('Items unavailable');
                    return r.json();
                }),
                fetch('assets/data/emblems.json').then(r => {
                    if (!r.ok) throw new Error('Emblems unavailable');
                    return r.json();
                }),
                fetch('assets/data/spells.json').then(r => {
                    if (!r.ok) throw new Error('Spells unavailable');
                    return r.json();
                })
            ]);

            itemsCatalog = catalogs[0];
            emblemsCatalog = catalogs[1];
            spellsCatalog = catalogs[2];

        } catch (catalogError) {
            console.warn('Build catalogs unavailable:', catalogError);
        }

        const lanes = Object.keys(buildsData);
        laneSelect.replaceChildren();

        lanes.forEach(lane => {
            const option = document.createElement('option');
            option.value = lane;
            option.textContent = lane;
            laneSelect.append(option);
        });

        if (!lanes.length) {
            laneSelect.append(new Option('غير متاح', ''));
        }

        status.textContent = 'البيانات الإحصائية من MLBBDex. قد تختلف النتائج حسب التحديث والرتبة.';
        updateMeta();

    } catch (error) {
        console.error('Competitive data error:', error);
        status.textContent = 'تعذر تحميل البيانات الإحصائية الآن. حاول تحديث الصفحة لاحقًا.';
        countersRoot.replaceChildren();
        buildsRoot.replaceChildren();
    }

    function updateMeta() {
        if (!countersData || !buildsData) return;

        const rank = rankSelect.value;
        const lane = laneSelect.value;
        const counter = countersData[rank] || countersData.all;
        const builds = (buildsData[lane] || {})[rank] || (buildsData[lane] || {}).all || [];

        countersRoot.replaceChildren();
        buildsRoot.replaceChildren();

        const counterSection = section('الكاونترات والإحصائيات', 'meta-subsection');

        if (counter && typeof counter.winRate === 'number') {
            counterSection.append(
                el('p', 'meta-stat', `معدل الفوز: ${counter.winRate}%`)
            );
        }

        const columns = el('div', 'counter-columns');

        function addCounterGroup(title, entries, className) {
            const group = el('div', 'counter-group');
            group.append(el('h3', '', title));
            const list = el('div', 'counter-heroes');

            (entries || []).forEach(item => {
                const matched = heroes.find(h => h.id === item.slug);
                const name = matched ? matched.name : item.slug;

                const link = el('a', 'counter-hero', '');
                link.href = `hero.html?id=${encodeURIComponent(item.slug)}`;
                link.append(
                    el('span', '', name),
                    el('small', className, `${item.advantage > 0 ? '+' : ''}${item.advantage}%`)
                );
                list.append(link);
            });

            if (!entries || !entries.length) {
                list.append(el('p', 'meta-empty', 'لا توجد بيانات متاحة.'));
            }

            group.append(list);
            columns.append(group);
        }

        addCounterGroup('يتفوق عليهم', counter && counter.strong, 'advantage-positive');
        addCounterGroup('يشكلون تحديًا', counter && counter.weak, 'advantage-negative');

        counterSection.append(columns);
        countersRoot.append(counterSection);

        const buildsSection = section(`أفضل التجهيزات - ${lane || 'غير محدد'}`, 'meta-subsection');
        const grid = el('div', 'skills-grid');

        (Array.isArray(builds) ? builds : []).forEach((build, index) => {
            const card = el('article', 'skill-card ranked-build');
            card.append(el('span', 'skill-number', `BUILD ${index + 1}`));
            card.append(el('h3', '', `التجهيز ${index + 1}`));

            card.append(el('h4', '', 'ترتيب شراء الأدوات'));

            const itemsGrid = el('div', 'build-items-grid');

            (build.items || []).forEach((item, itemIndex) => {
                const itemName = typeof item === 'string' ? item : item.name;
                const record = findCatalogRecord(itemsCatalog, itemName);

                const tile = el('div', 'build-item');
                const iconBox = el('div', 'build-item-icon');

                if (record && record.image) {
                    const image = document.createElement('img');
                    image.src = record.image;
                    image.alt = itemName;
                    image.loading = 'lazy';
                    image.onerror = () => {
                        image.remove();
                        iconBox.classList.add('build-item-missing');
                    };
                    iconBox.append(image);
                } else {
                    iconBox.classList.add('build-item-missing');
                }

                iconBox.append(
                    el('span', 'build-item-order', String(itemIndex + 1))
                );

                tile.title = itemName;
                tile.append(
                    iconBox,
                    el('span', 'build-item-name', itemName)
                );

                itemsGrid.append(tile);
            });

            card.append(itemsGrid);

            const emblem = findCatalogRecord(
                emblemsCatalog,
                build.emblem
            );

            const spell = findCatalogRecord(
                spellsCatalog,
                build.spell
            );

            addBuildAsset(
                card,
                'Emblem',
                build.emblem,
                emblem
            );

            const talentsBox = el('div', 'build-talents-section');
            talentsBox.append(el('h4', '', 'Talents'));

            const talentsList = el('div', 'build-talents-list');

            (build.talents || []).forEach((talent, index) => {
                const talentCard = el('div', 'build-talent-card');
                const icon = el('div', 'build-talent-icon');

                const slug = String(talent)
                    .trim()
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-|-$/g, '');

                const image = document.createElement('img');
                image.src = `https://mlbbdex.com/visuels/talents/${slug}.webp`;
                image.alt = talent;
                image.loading = 'lazy';

                image.onerror = () => {
                    image.remove();
                    icon.classList.add('build-talent-missing');
                };

                icon.append(image);
                talentCard.append(
                    icon,
                    el('span', 'build-talent-name', talent),
                    el('small', 'build-talent-tier', `Talent ${index + 1}`)
                );

                talentsList.append(talentCard);
            });

            if (!(build.talents || []).length) {
                talentsList.append(
                    el('span', 'build-talent', 'غير متاح')
                );
            }

            talentsBox.append(talentsList);
            card.append(talentsBox);

            addBuildAsset(
                card,
                'Battle Spell',
                build.spell,
                spell
            );

            if (typeof build.winRate === 'number') {
                card.append(el('p', 'meta-stat', `Win Rate: ${build.winRate}%`));
            }

            if (typeof build.pickRate === 'number') {
                card.append(el('p', 'meta-stat', `Pick Rate: ${build.pickRate}%`));
            }

            grid.append(card);
        });

        if (!builds.length) {
            grid.append(el('p', 'meta-empty', 'لا توجد تجهيزات متاحة لهذه الرتبة والمسار.'));
        }

        buildsSection.append(grid);
        buildsRoot.append(buildsSection);
    }

    rankSelect.addEventListener('change', updateMeta);
    laneSelect.addEventListener('change', updateMeta);
}

async function loadHero() {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');

    if (!id || !/^[a-z0-9-]+$/i.test(id)) {
        detailsRoot.textContent = 'رابط البطل غير صحيح.';
        return;
    }

    try {
        const response = await fetch('assets/data/heroes.generated.json');
        if (!response.ok) throw new Error('Database unavailable');

        const heroes = await response.json();

        let seoEntries = [];
        try {
            const seoResponse = await fetch('assets/data/heroes-seo-ar.json');
            if (seoResponse.ok) {
                seoEntries = await seoResponse.json();
            }
        } catch (seoError) {
            console.warn('SEO descriptions unavailable:', seoError);
        }

        const hero = heroes.find(item => item.id === id);

        if (!hero) {
            detailsRoot.textContent = 'لم يتم العثور على هذا البطل.';
            return;
        }

        const seo = seoEntries.find(item => item.id === id);
        renderHero(hero, seo);
        await renderCompetitiveData(hero, heroes);
    } catch (error) {
        console.error(error);
        detailsRoot.textContent = 'تعذر تحميل بيانات البطل.';
    }
}

loadHero();
