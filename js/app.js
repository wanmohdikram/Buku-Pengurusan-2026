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
    expandedCards: new Set()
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
    mandatoryGrid: document.getElementById('mandatoryGrid')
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
