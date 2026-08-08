/* ============================================
   ETS SEMASSA et fils - Gestion des Articles
   Script principal
   ============================================ */

// ============================================
// CONFIGURATION SUPABASE
// ============================================
const SUPABASE_CONFIG = {
    url: 'https://wivnrbkrtgdykkeebgoa.supabase.co',
    key: 'sb_publishable_6umdN4w_AUmx3DfCFPQaYw_ltB59dN_'
};

// ============================================
// INITIALISATION SUPABASE
// ============================================
let supabaseClient;
try {
    supabaseClient = window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.key);
    console.log('✅ Connexion Supabase initialisée');
} catch (error) {
    console.error('❌ Erreur initialisation Supabase:', error);
    showToast('Erreur de connexion à la base de données', 'error');
}

// ============================================
// ÉTAT DE L'APPLICATION
// ============================================
let articles = [];
let categories = [];
let filteredArticles = [];
let currentEditId = null;
let deleteTargetId = null;

// ============================================
// SÉLECTEURS DOM
// ============================================
const dom = {
    // Boutons principaux
    btnAddArticle: document.getElementById('btnAddArticle'),
    btnManageCategories: document.getElementById('btnManageCategories'),

    // Filtres
    searchInput: document.getElementById('searchInput'),
    categoryFilter: document.getElementById('categoryFilter'),

    // Compteur
    counterText: document.getElementById('counterText'),

    // États
    loadingState: document.getElementById('loadingState'),
    emptyState: document.getElementById('emptyState'),
    noResults: document.getElementById('noResults'),

    // Affichage
    tableContainer: document.getElementById('tableContainer'),
    articlesTableBody: document.getElementById('articlesTableBody'),
    cardsContainer: document.getElementById('cardsContainer'),

    // Modal article
    modalOverlay: document.getElementById('modalOverlay'),
    modalTitle: document.getElementById('modalTitle'),
    modalClose: document.getElementById('modalClose'),
    articleForm: document.getElementById('articleForm'),
    articleId: document.getElementById('articleId'),
    designation: document.getElementById('designation'),
    categorie: document.getElementById('categorie'),
    prixAchat: document.getElementById('prixAchat'),
    prixVente: document.getElementById('prixVente'),
    btnCancel: document.getElementById('btnCancel'),
    btnSubmit: document.getElementById('btnSubmit'),
    btnSubmitText: document.querySelector('#btnSubmit .btn-text'),
    btnSubmitSpinner: document.querySelector('#btnSubmit .btn-spinner'),
    margePreview: document.getElementById('margePreview'),
    margeValue: document.getElementById('margeValue'),

    // Modal suppression
    deleteModalOverlay: document.getElementById('deleteModalOverlay'),
    deleteModalClose: document.getElementById('deleteModalClose'),
    btnCancelDelete: document.getElementById('btnCancelDelete'),
    btnConfirmDelete: document.getElementById('btnConfirmDelete'),
    btnConfirmDeleteText: document.querySelector('#btnConfirmDelete .btn-text'),
    btnConfirmDeleteSpinner: document.querySelector('#btnConfirmDelete .btn-spinner'),

    // Modal catégories
    categoriesModalOverlay: document.getElementById('categoriesModalOverlay'),
    categoriesModalClose: document.getElementById('categoriesModalClose'),
    newCategoryName: document.getElementById('newCategoryName'),
    btnAddCategory: document.getElementById('btnAddCategory'),
    categoriesList: document.getElementById('categoriesList'),
    categoriesEmpty: document.getElementById('categoriesEmpty'),
    categoriesCount: document.getElementById('categoriesCount'),
    errorNewCategory: document.getElementById('errorNewCategory'),

    // Toast
    toastContainer: document.getElementById('toastContainer'),

    // Messages d'erreur
    errorDesignation: document.getElementById('errorDesignation'),
    errorCategorie: document.getElementById('errorCategorie'),
    errorPrixAchat: document.getElementById('errorPrixAchat'),
    errorPrixVente: document.getElementById('errorPrixVente')
};

// ============================================
// UTILITAIRES
// ============================================

function formatFCFA(value) {
    if (value === null || value === undefined || isNaN(value)) return '0 FCFA';
    const num = parseFloat(value);
    return num.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' FCFA';
}

function calculerMarge(prixAchat, prixVente) {
    const pa = parseFloat(prixAchat) || 0;
    const pv = parseFloat(prixVente) || 0;
    return pv - pa;
}

function getMargeClass(marge) {
    if (marge > 0) return 'positive';
    if (marge < 0) return 'negative';
    return 'zero';
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// ============================================
// TOAST NOTIFICATIONS
// ============================================
function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    const icon = type === 'success'
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>';

    toast.innerHTML = `${icon}<span>${escapeHtml(message)}</span>`;
    dom.toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.remove();
    }, 4000);
}

// ============================================
// CRUD CATÉGORIES
// ============================================

async function fetchCategories() {
    try {
        const { data, error } = await supabaseClient
            .from('categories')
            .select('*')
            .order('nom', { ascending: true });

        if (error) {
            console.error('Erreur chargement catégories:', error);
            return;
        }

        categories = data || [];
        populateCategorySelects();
        renderCategoriesList();

    } catch (err) {
        console.error('Erreur réseau catégories:', err);
    }
}

async function createCategory(nom) {
    try {
        const { data, error } = await supabaseClient
            .from('categories')
            .insert([{ nom: nom.trim() }])
            .select()
            .single();

        if (error) {
            if (error.code === '23505') {
                showToast('Cette catégorie existe déjà', 'error');
            } else {
                console.error('Erreur création catégorie:', error);
                showToast('Erreur lors de la création', 'error');
            }
            return null;
        }

        return data;
    } catch (err) {
        console.error('Erreur réseau création catégorie:', err);
        showToast('Erreur de connexion', 'error');
        return null;
    }
}

async function deleteCategory(id) {
    try {
        // Vérifier si des articles utilisent cette catégorie
        const articlesUsingCategory = articles.filter(a => a.categorie_id === id);
        if (articlesUsingCategory.length > 0) {
            showToast(`Impossible : ${articlesUsingCategory.length} article(s) utilisent cette catégorie`, 'error');
            return false;
        }

        const { error } = await supabaseClient
            .from('categories')
            .delete()
            .eq('id', id);

        if (error) {
            console.error('Erreur suppression catégorie:', error);
            showToast('Erreur lors de la suppression', 'error');
            return false;
        }

        return true;
    } catch (err) {
        console.error('Erreur réseau suppression catégorie:', err);
        showToast('Erreur de connexion', 'error');
        return false;
    }
}

// ============================================
// MISE À JOUR DES SELECTS DE CATÉGORIES
// ============================================

function populateCategorySelects() {
    // Select du formulaire article
    const currentFormValue = dom.categorie.value;
    dom.categorie.innerHTML = '<option value="">Sélectionner une catégorie</option>';
    categories.forEach(cat => {
        const option = document.createElement('option');
        option.value = cat.id;
        option.textContent = cat.nom;
        dom.categorie.appendChild(option);
    });
    if (currentFormValue) dom.categorie.value = currentFormValue;

    // Select du filtre
    const currentFilterValue = dom.categoryFilter.value;
    dom.categoryFilter.innerHTML = '<option value="">Toutes les catégories</option>';
    categories.forEach(cat => {
        const option = document.createElement('option');
        option.value = cat.id;
        option.textContent = cat.nom;
        dom.categoryFilter.appendChild(option);
    });
    if (currentFilterValue) dom.categoryFilter.value = currentFilterValue;
}

function getCategoryName(id) {
    const cat = categories.find(c => c.id === id);
    return cat ? cat.nom : id;
}

// ============================================
// RENDU LISTE CATÉGORIES (modal)
// ============================================

function renderCategoriesList() {
    dom.categoriesList.innerHTML = '';
    dom.categoriesCount.textContent = categories.length;

    if (categories.length === 0) {
        dom.categoriesEmpty.style.display = 'block';
        dom.categoriesList.style.display = 'none';
        return;
    }

    dom.categoriesEmpty.style.display = 'none';
    dom.categoriesList.style.display = 'flex';

    categories.forEach(cat => {
        const articlesCount = articles.filter(a => a.categorie_id === cat.id).length;

        const item = document.createElement('div');
        item.className = 'category-item';
        item.innerHTML = `
            <div style="display: flex; align-items: center;">
                <span class="category-item-name">${escapeHtml(cat.nom)}</span>
                <span class="category-item-count">${articlesCount} article${articlesCount > 1 ? 's' : ''}</span>
            </div>
            <div class="category-item-actions">
                <button class="btn btn-icon delete" onclick="handleDeleteCategory('${cat.id}')" title="Supprimer" aria-label="Supprimer ${escapeHtml(cat.nom)}">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="3 6 5 6 21 6"></polyline>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    </svg>
                </button>
            </div>
        `;
        dom.categoriesList.appendChild(item);
    });
}

async function handleDeleteCategory(id) {
    const success = await deleteCategory(id);
    if (success) {
        showToast('Catégorie supprimée');
        await fetchCategories();
    }
}

async function handleAddCategory() {
    dom.errorNewCategory.textContent = '';
    dom.newCategoryName.classList.remove('error');

    const nom = dom.newCategoryName.value.trim();
    if (!nom) {
        dom.errorNewCategory.textContent = 'Le nom de la catégorie est obligatoire';
        dom.newCategoryName.classList.add('error');
        return;
    }

    dom.btnAddCategory.disabled = true;
    const result = await createCategory(nom);
    dom.btnAddCategory.disabled = false;

    if (result) {
        showToast('Catégorie ajoutée');
        dom.newCategoryName.value = '';
        await fetchCategories();
    }
}

// ============================================
// CRUD ARTICLES
// ============================================

async function fetchArticles() {
    try {
        dom.loadingState.style.display = 'flex';
        dom.emptyState.style.display = 'none';
        dom.noResults.style.display = 'none';
        dom.tableContainer.style.display = 'none';
        dom.cardsContainer.style.display = 'none';

        const { data, error } = await supabaseClient
            .from('articles')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) {
            console.error('Erreur Supabase:', error);
            showToast('Erreur lors du chargement des articles', 'error');
            return;
        }

        articles = data || [];
        applyFilters();

    } catch (err) {
        console.error('Erreur réseau:', err);
        showToast('Erreur de connexion au serveur', 'error');
    } finally {
        dom.loadingState.style.display = 'none';
    }
}

async function createArticle(article) {
    try {
        const { data, error } = await supabaseClient
            .from('articles')
            .insert([article])
            .select()
            .single();

        if (error) {
            console.error('Erreur création:', error);
            showToast('Erreur lors de l\'ajout de l\'article', 'error');
            return null;
        }

        return data;
    } catch (err) {
        console.error('Erreur réseau création:', err);
        showToast('Erreur de connexion', 'error');
        return null;
    }
}

async function updateArticle(id, updates) {
    try {
        const { data, error } = await supabaseClient
            .from('articles')
            .update(updates)
            .eq('id', id)
            .select()
            .single();

        if (error) {
            console.error('Erreur mise à jour:', error);
            showToast('Erreur lors de la modification', 'error');
            return null;
        }

        return data;
    } catch (err) {
        console.error('Erreur réseau mise à jour:', err);
        showToast('Erreur de connexion', 'error');
        return null;
    }
}

async function deleteArticle(id) {
    try {
        const { error } = await supabaseClient
            .from('articles')
            .delete()
            .eq('id', id);

        if (error) {
            console.error('Erreur suppression:', error);
            showToast('Erreur lors de la suppression', 'error');
            return false;
        }

        return true;
    } catch (err) {
        console.error('Erreur réseau suppression:', err);
        showToast('Erreur de connexion', 'error');
        return false;
    }
}

// ============================================
// AFFICHAGE ARTICLES
// ============================================

function updateCounter() {
    const count = filteredArticles.length;
    const total = articles.length;

    if (total === 0) {
        dom.counterText.textContent = '';
    } else if (count === total) {
        dom.counterText.textContent = `${count} article${count > 1 ? 's' : ''}`;
    } else {
        dom.counterText.textContent = `${count} sur ${total} article${total > 1 ? 's' : ''}`;
    }
}

function renderTable() {
    dom.articlesTableBody.innerHTML = '';

    filteredArticles.forEach(article => {
        const marge = calculerMarge(article.prix_achat, article.prix_vente);
        const margeClass = getMargeClass(marge);
        const margeSign = marge > 0 ? '+' : '';
        const catName = getCategoryName(article.categorie_id);

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="designation">${escapeHtml(article.designation)}</td>
            <td><span class="category-badge">${escapeHtml(catName)}</span></td>
            <td class="numeric">${formatFCFA(article.prix_achat)}</td>
            <td class="numeric">${formatFCFA(article.prix_vente)}</td>
            <td class="numeric marge-${margeClass}">${margeSign}${formatFCFA(marge)}</td>
            <td class="actions">
                <div class="actions-group">
                    <button class="btn btn-icon edit" onclick="openEditModal('${article.id}')" title="Modifier" aria-label="Modifier ${escapeHtml(article.designation)}">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                        </svg>
                    </button>
                    <button class="btn btn-icon delete" onclick="openDeleteModal('${article.id}')" title="Supprimer" aria-label="Supprimer ${escapeHtml(article.designation)}">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        </svg>
                    </button>
                </div>
            </td>
        `;
        dom.articlesTableBody.appendChild(tr);
    });
}

function renderCards() {
    dom.cardsContainer.innerHTML = '';

    filteredArticles.forEach(article => {
        const marge = calculerMarge(article.prix_achat, article.prix_vente);
        const margeClass = getMargeClass(marge);
        const margeSign = marge > 0 ? '+' : '';
        const catName = getCategoryName(article.categorie_id);

        const card = document.createElement('div');
        card.className = 'article-card';
        card.innerHTML = `
            <div class="card-header">
                <div class="card-title">${escapeHtml(article.designation)}</div>
                <span class="card-category">${escapeHtml(catName)}</span>
            </div>
            <div class="card-details">
                <div class="card-detail">
                    <span class="card-detail-label">Prix d'achat</span>
                    <span class="card-detail-value">${formatFCFA(article.prix_achat)}</span>
                </div>
                <div class="card-detail">
                    <span class="card-detail-label">Prix de vente</span>
                    <span class="card-detail-value">${formatFCFA(article.prix_vente)}</span>
                </div>
            </div>
            <div class="card-marge">
                <span class="card-marge-label">Marge</span>
                <span class="card-marge-value ${margeClass}">${margeSign}${formatFCFA(marge)}</span>
            </div>
            <div class="card-actions">
                <button class="btn btn-secondary" onclick="openEditModal('${article.id}')">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                    </svg>
                    Modifier
                </button>
                <button class="btn btn-danger" onclick="openDeleteModal('${article.id}')">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="3 6 5 6 21 6"></polyline>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    </svg>
                    Supprimer
                </button>
            </div>
        `;
        dom.cardsContainer.appendChild(card);
    });
}

function updateDisplay() {
    updateCounter();

    if (articles.length === 0) {
        dom.emptyState.style.display = 'flex';
        dom.noResults.style.display = 'none';
        dom.tableContainer.style.display = 'none';
        dom.cardsContainer.style.display = 'none';
        return;
    }

    if (filteredArticles.length === 0) {
        dom.emptyState.style.display = 'none';
        dom.noResults.style.display = 'flex';
        dom.tableContainer.style.display = 'none';
        dom.cardsContainer.style.display = 'none';
        return;
    }

    dom.emptyState.style.display = 'none';
    dom.noResults.style.display = 'none';
    dom.tableContainer.style.display = '';   /* laisse le CSS responsive gérer */
    dom.cardsContainer.style.display = '';   /* laisse le CSS responsive gérer */

    renderTable();
    renderCards();
}

// ============================================
// FILTRES
// ============================================

function applyFilters() {
    const searchTerm = dom.searchInput.value.trim().toLowerCase();
    const categoryId = dom.categoryFilter.value;

    filteredArticles = articles.filter(article => {
        const matchesSearch = !searchTerm ||
            article.designation.toLowerCase().includes(searchTerm);
        const matchesCategory = !categoryId ||
            article.categorie_id === categoryId;
        return matchesSearch && matchesCategory;
    });

    updateDisplay();
}

// ============================================
// MODAL ARTICLE
// ============================================

function openAddModal() {
    currentEditId = null;
    dom.modalTitle.textContent = 'Ajouter un article';
    dom.articleForm.reset();
    dom.articleId.value = '';
    clearErrors();
    populateCategorySelects();
    updateMargePreview();
    dom.modalOverlay.style.display = 'flex';
    dom.designation.focus();
}

function openEditModal(id) {
    const article = articles.find(a => a.id === id);
    if (!article) return;

    currentEditId = id;
    dom.modalTitle.textContent = 'Modifier l\'article';
    dom.articleId.value = article.id;
    dom.designation.value = article.designation;
    populateCategorySelects();
    dom.categorie.value = article.categorie_id || '';
    dom.prixAchat.value = article.prix_achat;
    dom.prixVente.value = article.prix_vente;
    clearErrors();
    updateMargePreview();
    dom.modalOverlay.style.display = 'flex';
    dom.designation.focus();
}

function closeArticleModal() {
    dom.modalOverlay.style.display = 'none';
    currentEditId = null;
}

function updateMargePreview() {
    const pa = dom.prixAchat.value;
    const pv = dom.prixVente.value;

    if (pa !== '' && pv !== '') {
        const marge = calculerMarge(pa, pv);
        dom.margeValue.textContent = (marge >= 0 ? '' : '') + formatFCFA(marge);
        dom.margeValue.className = 'marge-value ' + getMargeClass(marge);
        dom.margePreview.style.display = 'flex';
    } else {
        dom.margePreview.style.display = 'none';
    }
}

// ============================================
// MODAL CATÉGORIES
// ============================================

function openCategoriesModal() {
    dom.errorNewCategory.textContent = '';
    dom.newCategoryName.value = '';
    dom.newCategoryName.classList.remove('error');
    renderCategoriesList();
    dom.categoriesModalOverlay.style.display = 'flex';
    dom.newCategoryName.focus();
}

function closeCategoriesModal() {
    dom.categoriesModalOverlay.style.display = 'none';
}

// ============================================
// MODAL SUPPRESSION
// ============================================

function openDeleteModal(id) {
    deleteTargetId = id;
    dom.deleteModalOverlay.style.display = 'flex';
}

function closeDeleteModal() {
    dom.deleteModalOverlay.style.display = 'none';
    deleteTargetId = null;
}

// ============================================
// VALIDATION
// ============================================

function clearErrors() {
    dom.errorDesignation.textContent = '';
    dom.errorCategorie.textContent = '';
    dom.errorPrixAchat.textContent = '';
    dom.errorPrixVente.textContent = '';
    dom.designation.classList.remove('error');
    dom.categorie.classList.remove('error');
    dom.prixAchat.classList.remove('error');
    dom.prixVente.classList.remove('error');
}

function validateForm() {
    clearErrors();
    let isValid = true;

    const designation = dom.designation.value.trim();
    if (!designation) {
        dom.errorDesignation.textContent = 'La désignation est obligatoire';
        dom.designation.classList.add('error');
        isValid = false;
    }

    const categorie = dom.categorie.value;
    if (!categorie) {
        dom.errorCategorie.textContent = 'La catégorie est obligatoire';
        dom.categorie.classList.add('error');
        isValid = false;
    }

    const prixAchat = dom.prixAchat.value;
    if (prixAchat === '' || prixAchat === null) {
        dom.errorPrixAchat.textContent = 'Le prix d\'achat est obligatoire';
        dom.prixAchat.classList.add('error');
        isValid = false;
    } else if (parseFloat(prixAchat) < 0) {
        dom.errorPrixAchat.textContent = 'Le prix doit être positif';
        dom.prixAchat.classList.add('error');
        isValid = false;
    }

    const prixVente = dom.prixVente.value;
    if (prixVente === '' || prixVente === null) {
        dom.errorPrixVente.textContent = 'Le prix de vente est obligatoire';
        dom.prixVente.classList.add('error');
        isValid = false;
    } else if (parseFloat(prixVente) < 0) {
        dom.errorPrixVente.textContent = 'Le prix doit être positif';
        dom.prixVente.classList.add('error');
        isValid = false;
    }

    return isValid;
}

// ============================================
// SOUMISSION DU FORMULAIRE ARTICLE
// ============================================

async function handleSubmit(e) {
    e.preventDefault();

    if (!validateForm()) return;

    const articleData = {
        designation: dom.designation.value.trim(),
        categorie_id: dom.categorie.value,
        prix_achat: parseFloat(dom.prixAchat.value),
        prix_vente: parseFloat(dom.prixVente.value)
    };

    dom.btnSubmit.disabled = true;
    dom.btnSubmitText.style.display = 'none';
    dom.btnSubmitSpinner.style.display = 'inline-flex';

    let result;
    if (currentEditId) {
        result = await updateArticle(currentEditId, articleData);
        if (result) showToast('Article modifié avec succès');
    } else {
        result = await createArticle(articleData);
        if (result) showToast('Article ajouté avec succès');
    }

    dom.btnSubmit.disabled = false;
    dom.btnSubmitText.style.display = 'inline';
    dom.btnSubmitSpinner.style.display = 'none';

    if (result) {
        closeArticleModal();
        await fetchArticles();
    }
}

// ============================================
// SUPPRESSION ARTICLE
// ============================================

async function handleConfirmDelete() {
    if (!deleteTargetId) return;

    dom.btnConfirmDelete.disabled = true;
    dom.btnConfirmDeleteText.style.display = 'none';
    dom.btnConfirmDeleteSpinner.style.display = 'inline-flex';

    const success = await deleteArticle(deleteTargetId);

    dom.btnConfirmDelete.disabled = false;
    dom.btnConfirmDeleteText.style.display = 'inline';
    dom.btnConfirmDeleteSpinner.style.display = 'none';

    if (success) {
        showToast('Article supprimé avec succès');
        closeDeleteModal();
        await fetchArticles();
    }
}

// ============================================
// ÉVÉNEMENTS
// ============================================

dom.btnAddArticle.addEventListener('click', openAddModal);
dom.btnManageCategories.addEventListener('click', openCategoriesModal);

dom.modalOverlay.addEventListener('click', (e) => {
    if (e.target === dom.modalOverlay) closeArticleModal();
});

dom.deleteModalOverlay.addEventListener('click', (e) => {
    if (e.target === dom.deleteModalOverlay) closeDeleteModal();
});

dom.categoriesModalOverlay.addEventListener('click', (e) => {
    if (e.target === dom.categoriesModalOverlay) closeCategoriesModal();
});

dom.modalClose.addEventListener('click', closeArticleModal);
dom.btnCancel.addEventListener('click', closeArticleModal);
dom.deleteModalClose.addEventListener('click', closeDeleteModal);
dom.btnCancelDelete.addEventListener('click', closeDeleteModal);
dom.categoriesModalClose.addEventListener('click', closeCategoriesModal);

dom.articleForm.addEventListener('submit', handleSubmit);
dom.btnConfirmDelete.addEventListener('click', handleConfirmDelete);
dom.btnAddCategory.addEventListener('click', handleAddCategory);

dom.newCategoryName.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        e.preventDefault();
        handleAddCategory();
    }
});

dom.searchInput.addEventListener('input', applyFilters);
dom.categoryFilter.addEventListener('change', applyFilters);

dom.prixAchat.addEventListener('input', updateMargePreview);
dom.prixVente.addEventListener('input', updateMargePreview);

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (dom.modalOverlay.style.display === 'flex') closeArticleModal();
        if (dom.deleteModalOverlay.style.display === 'flex') closeDeleteModal();
        if (dom.categoriesModalOverlay.style.display === 'flex') closeCategoriesModal();
    }
});

// ============================================
// DÉMARRAGE
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    fetchCategories();
    fetchArticles();
});
