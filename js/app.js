(() => {
  'use strict';

  const DATA_URL = 'data/guru.json';
  const CATEGORIES = ['Pentadbiran', 'Kurikulum', 'HEM', 'Kokurikulum'];
  const CATEGORY_LABELS = {
    Semua: 'Semua',
    Pentadbiran: 'Pentadbiran',
    Kurikulum: 'Kurikulum',
    HEM: 'Hal Ehwal Murid (HEM)',
    Kokurikulum: 'Kokurikulum'
  };
  const COLLAPSE_THRESHOLD = 8;

  const state = {
    data: null,
    search: '',
    category: 'Semua',
    sort: 'default',
    expandedCards: new Set(),
    activeLetterGuru: null,
    cachedHeaderDataUri: null
  };

  // Elemen DOM
  const dom = {
    schoolSession: document.getElementById('schoolSession'),
    schoolMeta: document.getElementById('schoolMeta'),
    footerSchool: document.getElementById('footerSchool'),
    sourceNoteText: document.getElementById('sourceNoteText'),
    statGuru: document.getElementById('statGuru'),
    statTugasan: document.getElementById('statTugasan'),
    statPentadbir: document.getElementById('statPentadbir'),
    statDipapar: document.getElementById('statDipapar'),
    searchInput: document.getElementById('searchInput'),
    btnClearSearch: document.getElementById('btnClearSearch'),
    sortSelect: document.getElementById('sortSelect'),
    filterChips: Array.from(document.querySelectorAll('.filter-chip')),
    resultSummary: document.getElementById('resultSummary'),
    printMeta: document.getElementById('printMeta'),
    teacherGrid: document.getElementById('teacherGrid'),
    initialState: document.getElementById('initialState'),
    initialStateText: document.getElementById('initialStateText'),
    emptyState: document.getElementById('emptyState'),
    emptyStateText: document.getElementById('emptyStateText'),
    errorState: document.getElementById('errorState'),
    btnResetFilters: document.getElementById('btnResetFilters'),
    btnRetryFetch: document.getElementById('btnRetryFetch'),
    btnPrint: document.getElementById('btnPrint'),
    filePicker: document.getElementById('filePicker'),
    mandatorySection: document.getElementById('mandatorySection'),
    btnToggleMandatory: document.getElementById('btnToggleMandatory'),
    mandatoryBody: document.getElementById('mandatoryBody'),
    mandatoryGrid: document.getElementById('mandatoryGrid'),
    letterModal: document.getElementById('letterModal'),
    letterPaper: document.getElementById('letterPaper'),
    letterSalutation: document.getElementById('letterSalutation'),
    letterIc: document.getElementById('letterIc'),
    letterRef: document.getElementById('letterRef'),
    letterDate: document.getElementById('letterDate'),
    letterSigner: document.getElementById('letterSigner'),
    btnCloseLetter: document.getElementById('btnCloseLetter'),
    btnDownloadDoc: document.getElementById('btnDownloadDoc'),
    btnDownloadPdf: document.getElementById('btnDownloadPdf')
  };

  // Utiliti keselamatan & teks
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function highlightMatch(text, query) {
    const raw = String(text ?? '');
    const trimmed = query.trim();
    if (!trimmed) return escapeHtml(raw);

    const regex = new RegExp(escapeRegex(trimmed), 'gi');
    let result = '';
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(raw)) !== null) {
      result += escapeHtml(raw.slice(lastIndex, match.index));
      result += `<mark class="search-hl">${escapeHtml(match[0])}</mark>`;
      lastIndex = match.index + match[0].length;
      if (match[0].length === 0) break;
    }

    result += escapeHtml(raw.slice(lastIndex));
    return result;
  }

  function getInitials(name) {
    const cleaned = String(name || '')
      .replace(/\b(Pn\.|En\.|Dr\.|Hj\.|Hjh\.|bin|binti|bt|a\/l|a\/p)\b/gi, ' ')
      .replace(/[^a-zA-Z\s]/g, ' ')
      .trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'GR';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function getRoleClass(peranan) {
    const role = String(peranan || '').toLowerCase().trim();
    if (role === 'guru penasihat') {
      return 'role-ajk';
    }
    if (
      role.includes('pengerusi') ||
      role.includes('ketua') ||
      role.includes('komandan') ||
      role === 'penasihat'
    ) {
      return 'role-pengerusi';
    }
    if (
      role.includes('setiausaha') ||
      role.includes('bendahari') ||
      role.includes('dokumentasi')
    ) {
      return 'role-setiausaha';
    }
    if (
      role.includes('penyelaras') ||
      role.includes('pengurus') ||
      role.includes('jurulatih') ||
      role.includes('prasekolah') ||
      role.includes('guru bantu')
    ) {
      return 'role-penyelaras';
    }
    return 'role-ajk';
  }

  function getCategoryClass(category) {
    switch (category) {
      case 'Pentadbiran': return 'pentadbiran';
      case 'Kurikulum': return 'kurikulum';
      case 'HEM': return 'hem';
      case 'Kokurikulum': return 'kokurikulum';
      default: return 'pentadbiran';
    }
  }

  // Inisialisasi metadata sekolah & tugasan mandatori
  function populateHeaderAndMeta(data) {
    const sekolah = data.sekolah || {};
    if (sekolah.sesi) dom.schoolSession.textContent = sekolah.sesi;

    const metaParts = [];
    if (sekolah.nama) {
      metaParts.push(sekolah.kod ? `${sekolah.nama} (${sekolah.kod})` : sekolah.nama);
    }
    if (sekolah.alamat) metaParts.push(sekolah.alamat);
    if (metaParts.length > 0) {
      dom.schoolMeta.textContent = metaParts.join(' • ');
      dom.footerSchool.textContent = metaParts[0];
    }

    if (sekolah.catatan) {
      dom.sourceNoteText.textContent = sekolah.catatan;
    }

    // Kira statistik keseluruhan
    const guruList = Array.isArray(data.guru) ? data.guru : [];
    const totalTasks = guruList.reduce(
      (sum, item) => sum + (Array.isArray(item.tugasan) ? item.tugasan.length : 0),
      0
    );
    const totalPentadbir = guruList.filter((item) => item.kumpulan === 'Pentadbir').length;

    dom.statGuru.textContent = guruList.length;
    dom.statTugasan.textContent = totalTasks;
    dom.statPentadbir.textContent = totalPentadbir;

    // Tugasan umum & mandatori
    const mandatory = Array.isArray(data.tugasanUmum) ? data.tugasanUmum : [];
    if (mandatory.length > 0) {
      dom.mandatoryGrid.innerHTML = mandatory
        .map(
          (item) => `
          <article class="mandatory-card">
            <h3>${escapeHtml(item.tajuk)}</h3>
            <p>${escapeHtml(item.huraian)}</p>
          </article>
        `
        )
        .join('');
      dom.mandatorySection.hidden = false;
    } else {
      dom.mandatorySection.hidden = true;
    }
  }

  // Kira bilangan guru bagi setiap kategori berdasarkan carian semasa
  function teacherMatchesSearch(guru, query) {
    if (!query) return true;
    const q = query.toLowerCase();
    const headerMatch = [guru.nama, guru.jawatan, guru.gred, guru.kelas, guru.catatan]
      .filter(Boolean)
      .some((val) => String(val).toLowerCase().includes(q));
    if (headerMatch) return true;

    const tasks = Array.isArray(guru.tugasan) ? guru.tugasan : [];
    return tasks.some((t) =>
      [t.unit, t.peranan, t.kategori, CATEGORY_LABELS[t.kategori]]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q))
    );
  }

  function updateCategoryCounts() {
    const guruList = state.data ? state.data.guru : [];
    const query = state.search.trim();
    const matchingSearch = guruList.filter((g) => teacherMatchesSearch(g, query));

    const counts = {
      Semua: matchingSearch.length,
      Pentadbiran: 0,
      Kurikulum: 0,
      HEM: 0,
      Kokurikulum: 0
    };

    matchingSearch.forEach((guru) => {
      const cats = new Set((guru.tugasan || []).map((t) => t.kategori));
      CATEGORIES.forEach((cat) => {
        if (cats.has(cat)) counts[cat] += 1;
      });
    });

    Object.entries(counts).forEach(([key, value]) => {
      const badge = document.getElementById(`count-${key}`);
      if (badge) badge.textContent = value;
    });
  }

  // Tapis dan susun senarai guru
  function getFilteredTeachers() {
    const guruList = state.data ? state.data.guru : [];
    const query = state.search.trim();
    const category = state.category;

    const filtered = guruList.filter((guru) => {
      if (!teacherMatchesSearch(guru, query)) return false;
      if (category === 'Semua') return true;
      return (guru.tugasan || []).some((t) => t.kategori === category);
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      const countA = (a.tugasan || []).length;
      const countB = (b.tugasan || []).length;

      switch (state.sort) {
        case 'nama-asc':
          return a.nama.localeCompare(b.nama, 'ms');
        case 'nama-desc':
          return b.nama.localeCompare(a.nama, 'ms');
        case 'tugasan-desc':
          return countB - countA || a.nama.localeCompare(b.nama, 'ms');
        case 'tugasan-asc':
          return countA - countB || a.nama.localeCompare(b.nama, 'ms');
        default: {
          const isAdminA = a.kumpulan === 'Pentadbir' ? 0 : 1;
          const isAdminB = b.kumpulan === 'Pentadbir' ? 0 : 1;
          if (isAdminA !== isAdminB) return isAdminA - isAdminB;
          if (isAdminA === 0) return 0; // kekalkan susunan hierarki pentadbir
          return a.nama.localeCompare(b.nama, 'ms');
        }
      }
    });

    return sorted;
  }

  // Bina HTML bagi satu kad guru
  function renderTeacherCard(guru, query, activeCategory) {
    const allTasks = Array.isArray(guru.tugasan) ? guru.tugasan : [];
    const isPentadbir = guru.kumpulan === 'Pentadbir';
    const isExpanded = state.expandedCards.has(guru.id) || query.length > 0;

    // Pecahan mengikut kategori (sentiasa kira daripada semua tugasan guru tersebut)
    const breakdownMap = {};
    allTasks.forEach((task) => {
      breakdownMap[task.kategori] = (breakdownMap[task.kategori] || 0) + 1;
    });

    const breakdownHtml = CATEGORIES.filter((cat) => breakdownMap[cat] > 0)
      .map((cat) => {
        const cls = getCategoryClass(cat);
        const label = cat === 'HEM' ? 'HEM' : cat;
        return `<span class="cat-pill cat-${cls}">${escapeHtml(label)} · ${breakdownMap[cat]}</span>`;
      })
      .join('');

    // Tugasan yang dipaparkan berdasarkan penapis kategori aktif
    const visibleTasks =
      activeCategory === 'Semua'
        ? allTasks
        : allTasks.filter((t) => t.kategori === activeCategory);

    // Kumpulkan tugasan mengikut kategori
    const grouped = {};
    visibleTasks.forEach((task) => {
      if (!grouped[task.kategori]) grouped[task.kategori] = [];
      grouped[task.kategori].push(task);
    });

    let renderedCount = 0;
    let hiddenCount = 0;

    const groupsHtml = CATEGORIES.filter((cat) => grouped[cat] && grouped[cat].length > 0)
      .map((cat) => {
        const cls = getCategoryClass(cat);
        let groupVisibleCount = 0;
        const itemsHtml = grouped[cat]
          .map((task) => {
            renderedCount += 1;
            const shouldCollapse = !isExpanded && renderedCount > COLLAPSE_THRESHOLD;
            if (shouldCollapse) {
              hiddenCount += 1;
            } else {
              groupVisibleCount += 1;
            }
            const roleClass = getRoleClass(task.peranan);
            return `
              <li class="task-item${shouldCollapse ? ' is-collapsed-item' : ''}">
                <span class="task-unit">${highlightMatch(task.unit, query)}</span>
                <span class="role-badge ${roleClass}">${highlightMatch(task.peranan, query)}</span>
              </li>
            `;
          })
          .join('');

        return `
          <div class="unit-group${groupVisibleCount === 0 ? ' is-collapsed-group' : ''}">
            <h4 class="unit-group-title title-${cls}">
              <span class="chip-dot dot-${cls}" aria-hidden="true"></span>
              <span>${escapeHtml(CATEGORY_LABELS[cat] || cat)} (${grouped[cat].length})</span>
            </h4>
            <ul class="task-list">
              ${itemsHtml}
            </ul>
          </div>
        `;
      })
      .join('');

    const totalVisible = visibleTasks.length;
    const totalLabel =
      activeCategory === 'Semua' ? 'Tugasan' : `${activeCategory}`;

    const expandButtonHtml =
      visibleTasks.length > COLLAPSE_THRESHOLD && query.length === 0
        ? `
          <button
            type="button"
            class="btn-expand-tasks no-print"
            data-toggle-id="${escapeHtml(guru.id)}"
            aria-expanded="${isExpanded ? 'true' : 'false'}"
          >
            ${
              isExpanded
                ? 'Ringkaskan senarai tugasan'
                : `Papar semua ${visibleTasks.length} tugasan (+${hiddenCount} lagi)`
            }
          </button>
        `
        : '';

    const kelasHtml = guru.kelas
      ? `<span class="kelas-pill">${highlightMatch(guru.kelas, query)}</span>`
      : '';

    const noteHtml = guru.catatan
      ? `<div class="card-note"><strong>Catatan:</strong> ${highlightMatch(guru.catatan, query)}</div>`
      : '';

    return `
      <article class="teacher-card${isPentadbir ? ' is-pentadbir' : ''}" data-id="${escapeHtml(guru.id)}">
        <div class="card-header">
          <div class="card-identity">
            <div class="avatar" aria-hidden="true">${escapeHtml(getInitials(guru.nama))}</div>
            <div class="identity-text">
              <h3 class="teacher-name">${highlightMatch(guru.nama, query)}</h3>
              <div class="teacher-meta">
                <span>${highlightMatch(guru.jawatan, query)}</span>
                ${guru.gred ? `<span class="gred-pill">${highlightMatch(guru.gred, query)}</span>` : ''}
                ${isPentadbir ? '<span class="pentadbir-pill">Pentadbir</span>' : ''}
              </div>
              ${kelasHtml}
            </div>
          </div>
          <div class="task-total-box" title="Jumlah tugasan: ${totalVisible}${activeCategory === 'Semua' ? '' : ` dalam ${activeCategory}`}">
            <span class="task-total-num">${totalVisible}</span>
            <span class="task-total-label">${escapeHtml(totalLabel)}</span>
          </div>
        </div>

        <div class="breakdown-strip" aria-label="Pecahan tugasan mengikut kategori">
          ${breakdownHtml || '<span class="cat-pill cat-pentadbiran">Tiada pecahan</span>'}
        </div>

        <div class="card-action-strip no-print">
          <button
            type="button"
            class="btn-letter"
            data-letter-id="${escapeHtml(guru.id)}"
            title="Pratonton dan muat turun surat lantikan rasmi ${escapeHtml(guru.nama)}"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
              <line x1="12" y1="18" x2="12" y2="12"/>
              <polyline points="9 15 12 18 15 15"/>
            </svg>
            <span>Muat Turun Surat Lantikan (PDF / Word)</span>
          </button>
        </div>

        <div class="card-body">
          ${groupsHtml}
          ${expandButtonHtml}
        </div>

        ${noteHtml}
      </article>
    `;
  }

  // Kemas kini paparan utama
  function render() {
    if (!state.data) return;

    dom.errorState.hidden = true;
    updateCategoryCounts();

    const query = state.search.trim();
    const categoryLabel = CATEGORY_LABELS[state.category] || state.category;
    const totalAll = state.data.guru.length;

    // Papar rekod hanya apabila carian dibuat
    if (!query) {
      dom.teacherGrid.innerHTML = '';
      dom.emptyState.hidden = true;
      dom.initialState.hidden = false;
      dom.statDipapar.textContent = '0';

      if (state.category !== 'Semua') {
        dom.initialStateText.textContent =
          `Taip nama guru, unit atau jawatankuasa pada kotak carian di atas untuk memaparkan rekod dalam kategori ${categoryLabel}.`;
        dom.resultSummary.innerHTML =
          `Menunggu carian dalam kategori <strong>${escapeHtml(categoryLabel)}</strong> (${totalAll} rekod tersedia).`;
      } else {
        dom.initialStateText.textContent =
          'Taip nama guru, unit atau jawatankuasa pada kotak carian di atas untuk memaparkan rekod tugasan.';
        dom.resultSummary.innerHTML =
          `Taip nama guru atau kata kunci untuk memaparkan rekod (${totalAll} rekod tersedia).`;
      }

      updatePrintMeta(0, totalAll, '', categoryLabel);
      return;
    }

    dom.initialState.hidden = true;

    const list = getFilteredTeachers();
    dom.statDipapar.textContent = list.length;

    dom.resultSummary.innerHTML =
      `Menunjukkan <strong>${list.length}</strong> daripada ${totalAll} rekod bagi carian "<strong>${escapeHtml(query)}</strong>"` +
      (state.category !== 'Semua' ? ` dalam kategori <strong>${escapeHtml(categoryLabel)}</strong>.` : '.');

    updatePrintMeta(list.length, totalAll, query, categoryLabel);

    if (list.length === 0) {
      dom.teacherGrid.innerHTML = '';
      dom.emptyState.hidden = false;
      dom.emptyStateText.textContent = query
        ? `Tiada rekod sepadan dengan "${query}"${state.category !== 'Semua' ? ` dalam kategori ${categoryLabel}` : ''}. Cuba kata kunci lain atau set semula penapis.`
        : `Tiada rekod guru di bawah kategori ${categoryLabel}.`;
      return;
    }

    dom.emptyState.hidden = true;
    dom.teacherGrid.innerHTML = list
      .map((guru) => renderTeacherCard(guru, query, state.category))
      .join('');
  }

  function updatePrintMeta(shown, total, query, categoryLabel) {
    const now = new Date();
    const formattedDate = now.toLocaleDateString('ms-MY', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
    const parts = [
      `<strong>Kategori:</strong> ${escapeHtml(categoryLabel)}`,
      `<strong>Rekod:</strong> ${shown} / ${total}`
    ];
    if (query) {
      parts.push(`<strong>Carian:</strong> "${escapeHtml(query)}"`);
    }
    parts.push(`<strong>Tarikh Cetak:</strong> ${escapeHtml(formattedDate)}`);
    dom.printMeta.innerHTML = parts.join(' &nbsp;|&nbsp; ');
  }

  function resetFilters() {
    state.search = '';
    state.category = 'Semua';
    state.sort = 'default';
    dom.searchInput.value = '';
    dom.btnClearSearch.hidden = true;
    dom.sortSelect.value = 'default';
    updateActiveFilterChip();
    render();
    dom.searchInput.focus();
  }

  function updateActiveFilterChip() {
    dom.filterChips.forEach((chip) => {
      const isActive = chip.dataset.category === state.category;
      chip.classList.toggle('active', isActive);
      chip.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
  }

  // Muat data JSON
  function applyLoadedData(json) {
    if (!json || !Array.isArray(json.guru)) {
      throw new Error('Struktur fail JSON tidak sah (tiada senarai "guru").');
    }
    state.data = json;
    dom.errorState.hidden = true;
    populateHeaderAndMeta(json);
    render();
    dom.searchInput.focus();
  }

  async function loadData() {
    try {
      const response = await fetch(DATA_URL, { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const json = await response.json();
      applyLoadedData(json);
    } catch (err) {
      console.warn('Gagal memuat data melalui fetch:', err);
      dom.teacherGrid.innerHTML = '';
      dom.initialState.hidden = true;
      dom.emptyState.hidden = true;
      dom.errorState.hidden = false;
      dom.resultSummary.textContent = 'Gagal memuat data/guru.json.';
      dom.statDipapar.textContent = '0';
    }
  }

  // =========================================================================
  // Surat Lantikan Rasmi (Pratonton, PDF & Word .doc)
  // =========================================================================

  const LETTER_UNIT_TITLES = {
    Pentadbiran: 'UNIT : PENGURUSAN & PENTADBIRAN',
    Kurikulum: 'UNIT : KURIKULUM',
    HEM: 'UNIT : HAL EHWAL MURID',
    Kokurikulum: 'UNIT : KOKURIKULUM & SUKAN'
  };

  function getLetterConfig() {
    const cfg = (state.data && state.data.suratLantikan) || {};
    return {
      kementerian: cfg.kementerian || 'KEMENTERIAN PENDIDIKAN',
      namaSekolah: cfg.namaSekolah || 'Sekolah Kebangsaan Ijok',
      alamatBaris1: cfg.alamatBaris1 || 'Batu 7 Ijok',
      alamatBaris2: cfg.alamatBaris2 || '45600 Bestari Jaya',
      alamatBaris3: cfg.alamatBaris3 || 'Selangor Darul Ehsan',
      tel: cfg.tel || '03-32791277',
      emel: cfg.emel || 'BBA3011@moe.edu.my',
      lamanWeb: cfg.lamanWeb || 'https://sites.google.com/moe-dl.edu.my/skijok/utama',
      rujukan: cfg.rujukan || 'SKI 100-1/9/1 (   )',
      tarikh: cfg.tarikh || '4 JANUARI 2026',
      sesi: cfg.sesi || 'SESI 2026',
      tempoh: cfg.tempoh || '4 JANUARI 2026 – 4 DISEMBER 2026',
      jpn: cfg.jpn || 'Jabatan Pendidikan Negeri Selangor',
      ppd: cfg.ppd || 'Pejabat Pendidikan Daerah Kuala Selangor',
      namaRingkas: cfg.namaRingkas || 'SK Ijok',
      moto: Array.isArray(cfg.moto) && cfg.moto.length
        ? cfg.moto
        : ['WAWASAN KEMAKMURAN BERSAMA 2030', 'BERKHIDMAT UNTUK NEGARA'],
      penandatangan: Array.isArray(cfg.penandatangan) && cfg.penandatangan.length
        ? cfg.penandatangan
        : [
            {
              id: 'pkp',
              label: 'PK Pentadbiran (b/p Guru Besar)',
              nama: 'RUZAIDI BIN SIDEK',
              jawatan: 'PENOLONG KANAN PENTADBIRAN',
              bp: 'B/P GURU BESAR'
            }
          ],
      sk: Array.isArray(cfg.sk) && cfg.sk.length
        ? cfg.sk
        : ['Fail Peribadi', 'Fail Pengurusan & Pentadbiran', 'Fail Unit Kurikulum/HEM/Kokurikulum/Sukan']
    };
  }

  function detectSalutation(nama) {
    const s = ` ${String(nama || '').toLowerCase()} `;
    if (/\s(pn\.|puan|binti|bt\.?|a\/p)\s/.test(s)) return 'Puan';
    if (/\s(en\.|encik|bin|b\.|a\/l)\s/.test(s)) return 'Tuan';
    return 'Tuan';
  }

  function cleanRecipientName(nama) {
    return String(nama || '')
      .replace(/^(Pn\.|En\.|Puan|Encik)\s+/i, '')
      .trim()
      .toUpperCase();
  }

  function formatLetterTaskLine(task) {
    const peranan = String(task.peranan || '').trim();
    const unit = String(task.unit || '').trim();
    if (!peranan) return unit;
    if (!unit) return peranan;
    const pLower = peranan.toLowerCase();
    const uLower = unit.toLowerCase();
    if (uLower.startsWith(pLower)) return unit;
    if (pLower === 'guru prasekolah' && uLower === 'prasekolah') return 'Guru Prasekolah';
    if (pLower === 'penyelaras' && uLower.startsWith('pengurusan ')) return `${peranan} ${unit}`;
    return `${peranan} ${unit}`;
  }

  function getGroupedLetterTasks(guru) {
    const tasks = Array.isArray(guru.tugasan) ? guru.tugasan : [];
    const grouped = {
      Pentadbiran: [],
      Kurikulum: [],
      HEM: [],
      Kokurikulum: []
    };

    tasks.forEach((task) => {
      const cat = grouped[task.kategori] ? task.kategori : 'Pentadbiran';
      grouped[cat].push(formatLetterTaskLine(task));
    });

    // Tambah Guru Kelas / Guru Damping di bahagian Kurikulum seperti amalan surat sekolah
    if (guru.kelas) {
      const kelasLower = guru.kelas.toLowerCase();
      const alreadyExists = grouped.Kurikulum.some((line) => line.toLowerCase().includes(kelasLower));
      if (!alreadyExists) {
        grouped.Kurikulum.push(guru.kelas);
      }
    }

    return grouped;
  }

  function getActiveLetterOptions() {
    const cfg = getLetterConfig();
    const signerId = dom.letterSigner.value;
    const signer = cfg.penandatangan.find((s) => s.id === signerId) || cfg.penandatangan[0];
    return {
      cfg,
      salutation: dom.letterSalutation.value || 'Tuan',
      ic: dom.letterIc.value.trim(),
      rujukan: dom.letterRef.value.trim() || cfg.rujukan,
      tarikh: dom.letterDate.value.trim() || cfg.tarikh,
      signer
    };
  }

  function renderLetterPreview() {
    const guru = state.activeLetterGuru;
    if (!guru) return;

    const opts = getActiveLetterOptions();
    const { cfg, salutation, ic, rujukan, tarikh, signer } = opts;
    const grouped = getGroupedLetterTasks(guru);
    const recipientName = cleanRecipientName(guru.nama);
    const salLower = salutation.toLowerCase();

    const unitsHtml = CATEGORIES.filter((cat) => grouped[cat].length > 0)
      .map((cat) => {
        const items = grouped[cat].map((line) => `<li>${escapeHtml(line)}</li>`).join('');
        return `
          <div class="letter-unit-section">
            <h3 class="letter-unit-heading">${escapeHtml(LETTER_UNIT_TITLES[cat])}</h3>
            <ol class="letter-unit-list">${items}</ol>
          </div>
        `;
      })
      .join('');

    const mottosHtml = cfg.moto
      .map((m) => `<p>&ldquo;${escapeHtml(m)}&rdquo;</p>`)
      .join('');

    const skHtml = cfg.sk.map((s) => `<li>${escapeHtml(s)}</li>`).join('');

    dom.letterPaper.innerHTML = `
      <div class="letter-head">
        <img
          src="assets/header-surat.png"
          alt="${escapeHtml(cfg.kementerian)} — ${escapeHtml(cfg.namaSekolah)}"
          class="letter-head-banner-img"
        >
      </div>

      <div class="letter-ref-block">
        <table class="letter-ref-table">
          <tr><td class="lr-label">Ruj Kami</td><td>: ${escapeHtml(rujukan)}</td></tr>
          <tr><td class="lr-label">Tarikh</td><td>: ${escapeHtml(tarikh)}</td></tr>
        </table>
      </div>

      <div class="letter-recipient">
        <div class="lr-kepada">Kepada :</div>
        <div class="lr-name">${escapeHtml(recipientName)}</div>
        ${ic ? `<div class="lr-ic">${escapeHtml(ic)}</div>` : ''}
      </div>

      <p class="letter-salutation">${escapeHtml(salutation)},</p>

      <h2 class="letter-title">PELANTIKAN SEBAGAI JAWATANKUASA/GURU PENASIHAT PERINGKAT SEKOLAH ${escapeHtml(cfg.sesi)}</h2>

      <p class="letter-para">
        Berhubung perkara di atas, dimaklumkan bahawa dengan kuasa yang diberikan kepada saya oleh Seksyen 130 Akta Pendidikan 1996 seperti termaktub dalam Peraturan (4) Warta Kerajaan bertarikh 21 Mei 1998 P.U.(A) 196, bahawa tuan/puan telah dilantik sebagai Jawatankuasa/Guru Penasihat seperti dalam senarai berkuatkuasa mulai <strong><u>${escapeHtml(cfg.tempoh)}.</u></strong>
      </p>

      <div class="letter-para-num">
        <span class="lp-num">2.</span>
        <span>Bersama - sama ini disertakan senarai tugas dan tanggungjawab yang perlu dilaksanakan oleh tuan/puan.</span>
      </div>

      <div class="letter-units">${unitsHtml}</div>

      <p class="letter-para">
        serta melaksanakan tugas-tugas lain yang diarahkan dari semasa ke semasa oleh Kementerian Pendidikan Malaysia, ${escapeHtml(cfg.jpn)}, ${escapeHtml(cfg.ppd)} dan ${escapeHtml(cfg.namaRingkas)}.
      </p>

      <div class="letter-para-num">
        <span class="lp-num">3.</span>
        <span>Semoga dengan pelantikan ini ${escapeHtml(salLower)} dapat menjalankan tanggungjawab untuk meningkatkan prestasi perkhidmatan pendidikan.</span>
      </div>

      <div class="letter-closing">
        <p class="letter-para">Sekian, terima kasih.</p>
        <div class="letter-mottos">${mottosHtml}</div>
        <p class="letter-para">Saya yang menjalankan amanah,</p>
        <div class="letter-sign-space"></div>
        <div class="letter-sign-block">
          <div class="ls-name">(${escapeHtml(signer.nama)})</div>
          <div class="ls-detail">${escapeHtml(signer.jawatan)}</div>
          ${signer.bp ? `<div class="ls-detail">${escapeHtml(signer.bp)}</div>` : ''}
          <div class="ls-detail">${escapeHtml(cfg.namaRingkas)}</div>
          <div class="ls-detail">${escapeHtml(cfg.alamatBaris1)}</div>
          <div class="ls-detail">${escapeHtml(cfg.alamatBaris2)}</div>
          <div class="ls-detail">${escapeHtml(cfg.alamatBaris3)}</div>
        </div>
      </div>

      <div class="letter-sk">
        <span>s.k.</span>
        <ol class="letter-sk-list">${skHtml}</ol>
      </div>
    `;
  }

  function populateSignerOptions() {
    const cfg = getLetterConfig();
    dom.letterSigner.innerHTML = cfg.penandatangan
      .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.label)}</option>`)
      .join('');
  }

  function openLetterModal(guruId) {
    if (!state.data) return;
    const guru = state.data.guru.find((g) => g.id === guruId);
    if (!guru) return;

    const cfg = getLetterConfig();
    state.activeLetterGuru = guru;
    populateSignerOptions();
    dom.letterSalutation.value = detectSalutation(guru.nama);
    dom.letterIc.value = '';
    dom.letterRef.value = cfg.rujukan;
    dom.letterDate.value = cfg.tarikh;

    renderLetterPreview();
    dom.letterModal.hidden = false;
    document.body.classList.add('modal-open');
    dom.btnCloseLetter.focus();
  }

  function closeLetterModal() {
    dom.letterModal.hidden = true;
    document.body.classList.remove('modal-open');
    state.activeLetterGuru = null;
  }

  function slugifyFileName(text) {
    return String(text || 'Guru')
      .replace(/^(Pn\.|En\.|Puan|Encik)\s+/i, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'Guru';
  }

  async function loadImageAsDataUri(url) {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const blob = await res.blob();
      return await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }

  async function downloadLetterDoc() {
    const guru = state.activeLetterGuru;
    if (!guru) return;

    if (state.cachedHeaderDataUri === null) {
      state.cachedHeaderDataUri = (await loadImageAsDataUri('assets/header-surat.png')) || '';
    }

    const { cfg, salutation, ic, rujukan, tarikh, signer } = getActiveLetterOptions();
    const grouped = getGroupedLetterTasks(guru);
    const recipientName = cleanRecipientName(guru.nama);
    const salLower = salutation.toLowerCase();

    const headerDocHtml = state.cachedHeaderDataUri
      ? `<div style="border-bottom:2.2pt solid #000000;padding-bottom:4pt;margin-bottom:12pt;"><img src="${state.cachedHeaderDataUri}" alt="${escapeHtml(cfg.kementerian)} - ${escapeHtml(cfg.namaSekolah)}" style="width:100%;height:auto;display:block;"></div>`
      : `<div style="border-bottom:2.2pt solid #000000;padding-bottom:6pt;margin-bottom:12pt;font-family:'Times New Roman',serif;">
          <div style="font-weight:bold;font-size:10.5pt;">${escapeHtml(cfg.kementerian)}</div>
          <div style="font-weight:bold;font-size:10.5pt;">${escapeHtml(cfg.namaSekolah)}</div>
          <div>${escapeHtml(cfg.alamatBaris1)}, ${escapeHtml(cfg.alamatBaris2)}, ${escapeHtml(cfg.alamatBaris3)}</div>
        </div>`;

    const unitsDocHtml = CATEGORIES.filter((cat) => grouped[cat].length > 0)
      .map((cat) => {
        const items = grouped[cat]
          .map((line) => `<li style="margin-bottom:2pt;">${escapeHtml(line)}</li>`)
          .join('');
        return `
          <p style="margin:10pt 0 4pt 18pt;font-weight:bold;font-size:10pt;">${escapeHtml(LETTER_UNIT_TITLES[cat])}</p>
          <ol style="margin:0 0 8pt 36pt;padding:0;font-size:10pt;">${items}</ol>
        `;
      })
      .join('');

    const mottosDocHtml = cfg.moto
      .map((m) => `<p style="margin:0 0 4pt 0;font-weight:bold;font-size:10.5pt;">&ldquo;${escapeHtml(m)}&rdquo;</p>`)
      .join('');

    const skDocHtml = cfg.sk
      .map((s, idx) => `<p style="margin:0 0 1pt 0;">${idx + 1}. ${escapeHtml(s)}</p>`)
      .join('');

    const docHtml = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8">
  <title>Surat Lantikan ${escapeHtml(recipientName)}</title>
  <!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
  <style>
    @page { size: A4 portrait; margin: 18mm 20mm 18mm 20mm; }
    body { font-family: Arial, Tahoma, sans-serif; font-size: 10.5pt; line-height: 1.42; color: #000000; }
    table { border-collapse: collapse; }
  </style>
</head>
<body>
  ${headerDocHtml}

  <table style="width:100%;margin-bottom:14pt;font-size:10pt;">
    <tr>
      <td style="width:58%;"></td>
      <td style="width:16%;">Ruj Kami</td>
      <td style="width:26%;">: ${escapeHtml(rujukan)}</td>
    </tr>
    <tr>
      <td></td>
      <td>Tarikh</td>
      <td>: ${escapeHtml(tarikh)}</td>
    </tr>
  </table>

  <p style="margin:0 0 12pt 0;">Kepada :</p>
  <p style="margin:0 0 2pt 0;font-weight:bold;">${escapeHtml(recipientName)}</p>
  ${ic ? `<p style="margin:0 0 12pt 0;font-weight:bold;">${escapeHtml(ic)}</p>` : '<p style="margin:0 0 12pt 0;"></p>'}

  <p style="margin:0 0 10pt 0;">${escapeHtml(salutation)},</p>

  <p style="margin:0 0 10pt 0;font-weight:bold;font-size:10.2pt;">PELANTIKAN SEBAGAI JAWATANKUASA/GURU PENASIHAT PERINGKAT SEKOLAH ${escapeHtml(cfg.sesi)}</p>

  <p style="margin:0 0 10pt 0;text-align:justify;">
    Berhubung perkara di atas, dimaklumkan bahawa dengan kuasa yang diberikan kepada saya oleh Seksyen 130 Akta Pendidikan 1996 seperti termaktub dalam Peraturan (4) Warta Kerajaan bertarikh 21 Mei 1998 P.U.(A) 196, bahawa tuan/puan telah dilantik sebagai Jawatankuasa/Guru Penasihat seperti dalam senarai berkuatkuasa mulai <b><u>${escapeHtml(cfg.tempoh)}.</u></b>
  </p>

  <p style="margin:0 0 8pt 0;text-align:justify;">2. &nbsp;&nbsp;Bersama - sama ini disertakan senarai tugas dan tanggungjawab yang perlu dilaksanakan oleh tuan/puan.</p>

  ${unitsDocHtml}

  <p style="margin:10pt 0 10pt 0;text-align:justify;">
    serta melaksanakan tugas-tugas lain yang diarahkan dari semasa ke semasa oleh Kementerian Pendidikan Malaysia, ${escapeHtml(cfg.jpn)}, ${escapeHtml(cfg.ppd)} dan ${escapeHtml(cfg.namaRingkas)}.
  </p>

  <p style="margin:0 0 12pt 0;text-align:justify;">3. &nbsp;&nbsp;Semoga dengan pelantikan ini ${escapeHtml(salLower)} dapat menjalankan tanggungjawab untuk meningkatkan prestasi perkhidmatan pendidikan.</p>

  <p style="margin:0 0 12pt 0;">Sekian, terima kasih.</p>

  <div style="margin:0 0 14pt 0;">${mottosDocHtml}</div>

  <p style="margin:0 0 42pt 0;">Saya yang menjalankan amanah,</p>

  <p style="margin:0;font-weight:bold;font-size:10.2pt;">(${escapeHtml(signer.nama)})</p>
  <p style="margin:0;font-size:9pt;">${escapeHtml(signer.jawatan)}</p>
  ${signer.bp ? `<p style="margin:0;font-size:9pt;">${escapeHtml(signer.bp)}</p>` : ''}
  <p style="margin:0;font-size:9pt;">${escapeHtml(cfg.namaRingkas.toUpperCase())}</p>
  <p style="margin:0;font-size:9pt;">${escapeHtml(cfg.alamatBaris1.toUpperCase())}</p>
  <p style="margin:0;font-size:9pt;">${escapeHtml(cfg.alamatBaris2.toUpperCase())}</p>
  <p style="margin:0;font-size:9pt;">${escapeHtml(cfg.alamatBaris3.toUpperCase())}</p>

  <table style="margin-top:20pt;font-size:9.5pt;">
    <tr>
      <td style="vertical-align:top;padding-right:16pt;">s.k.</td>
      <td>${skDocHtml}</td>
    </tr>
  </table>
</body>
</html>`;

    const blob = new Blob(['\ufeff', docHtml], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Surat_Lantikan_${slugifyFileName(guru.nama)}_2026.doc`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function printLetterPdf() {
    const guru = state.activeLetterGuru;
    if (!guru) return;

    const originalTitle = document.title;
    document.title = `Surat_Lantikan_${slugifyFileName(guru.nama)}_2026`;
    document.body.classList.add('printing-letter');

    const cleanup = () => {
      document.body.classList.remove('printing-letter');
      document.title = originalTitle;
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1500);
  }

  // Pendaftaran event
  function bindEvents() {
    dom.searchInput.addEventListener('input', (event) => {
      state.search = event.target.value;
      dom.btnClearSearch.hidden = state.search.length === 0;
      render();
    });

    dom.btnClearSearch.addEventListener('click', () => {
      state.search = '';
      dom.searchInput.value = '';
      dom.btnClearSearch.hidden = true;
      render();
      dom.searchInput.focus();
    });

    dom.sortSelect.addEventListener('change', (event) => {
      state.sort = event.target.value;
      render();
    });

    dom.filterChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        state.category = chip.dataset.category || 'Semua';
        updateActiveFilterChip();
        render();
      });
    });

    dom.teacherGrid.addEventListener('click', (event) => {
      const letterBtn = event.target.closest('.btn-letter');
      if (letterBtn && letterBtn.dataset.letterId) {
        openLetterModal(letterBtn.dataset.letterId);
        return;
      }

      const btn = event.target.closest('.btn-expand-tasks');
      if (!btn) return;
      const id = btn.dataset.toggleId;
      if (!id) return;
      if (state.expandedCards.has(id)) {
        state.expandedCards.delete(id);
      } else {
        state.expandedCards.add(id);
      }
      render();
    });

    // Event Modal Surat Lantikan
    dom.btnCloseLetter.addEventListener('click', closeLetterModal);
    dom.letterModal.addEventListener('click', (event) => {
      if (event.target === dom.letterModal) closeLetterModal();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !dom.letterModal.hidden) {
        closeLetterModal();
      }
    });
    [dom.letterSalutation, dom.letterIc, dom.letterRef, dom.letterDate, dom.letterSigner].forEach((el) => {
      el.addEventListener('input', renderLetterPreview);
      el.addEventListener('change', renderLetterPreview);
    });
    dom.btnDownloadDoc.addEventListener('click', downloadLetterDoc);
    dom.btnDownloadPdf.addEventListener('click', printLetterPdf);

    dom.btnResetFilters.addEventListener('click', resetFilters);
    dom.btnRetryFetch.addEventListener('click', loadData);

    dom.btnPrint.addEventListener('click', () => {
      if (state.data) {
        const list = getFilteredTeachers();
        updatePrintMeta(
          list.length,
          state.data.guru.length,
          state.search.trim(),
          CATEGORY_LABELS[state.category] || state.category
        );
      }
      window.print();
    });

    dom.filePicker.addEventListener('change', (event) => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          applyLoadedData(parsed);
        } catch (err) {
          alert('Fail JSON yang dipilih tidak sah: ' + err.message);
        }
      };
      reader.readAsText(file, 'utf-8');
    });

    dom.btnToggleMandatory.addEventListener('click', () => {
      const expanded = dom.btnToggleMandatory.getAttribute('aria-expanded') === 'true';
      dom.btnToggleMandatory.setAttribute('aria-expanded', expanded ? 'false' : 'true');
      dom.mandatoryBody.hidden = expanded;
    });
  }

  bindEvents();
  loadData();
})();
