// js/app.js

// ==================== 1. СОСТОЯНИЕ ПРИЛОЖЕНИЯ ====================
let currentRecipeId = null;
let currentPortions = 1;
let cart = [];

// Фиксированные категории
const CATEGORIES = ['завтрак', 'перекус', 'обед', 'ужин', 'суп', 'салат', 'напиток'];

// ==================== 2. ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ====================

function getRecipeById(id) {
    return RECIPES.find(r => r.id === id);
}

function getIngredientWeight(ingredient) {
    if (ingredient.unit === 'шт') {
        // Сначала берём weightPerUnit из ингредиента, потом из справочника
        if (ingredient.weightPerUnit !== null) {
            return ingredient.amount * ingredient.weightPerUnit;
        }
        // Если нет в ингредиенте, ищем в справочнике
        const product = getProductData(ingredient.name);
        if (product && product.weightPerUnit) {
            return ingredient.amount * product.weightPerUnit;
        }
        return ingredient.amount; // fallback
    }
    // Для граммов, мл — amount уже в граммах/миллилитрах
    if (ingredient.unit === 'г' || ingredient.unit === 'мл') {
        return ingredient.amount;
    }
    // Для ложек — примерный пересчёт
    if (ingredient.unit === 'ст.л.') {
        return ingredient.amount * 15;
    }
    if (ingredient.unit === 'ч.л.') {
        return ingredient.amount * 5;
    }
    return ingredient.amount;
}

function getProductData(productName) {
    return PRODUCTS_DB[productName.toLowerCase()] || null;
}

function getIngredientCalories(ingredient, portions) {
    const product = getProductData(ingredient.name);
    if (!product) return 0;
    const baseWeight = getIngredientWeight(ingredient);
    const totalWeight = baseWeight * portions;
    return Math.round((totalWeight / 100) * product.cal);
}

function getIngredientNutrition(ingredient, portions) {
    const product = getProductData(ingredient.name);
    if (!product) return { cal: 0, p: 0, f: 0, c: 0 };
    const baseWeight = getIngredientWeight(ingredient);
    const totalWeight = baseWeight * portions;
    const factor = totalWeight / 100;
    return {
        cal: Math.round(product.cal * factor),
        p: Math.round(product.p * factor * 10) / 10,
        f: Math.round(product.f * factor * 10) / 10,
        c: Math.round(product.c * factor * 10) / 10
    };
}

function getTotalCalories(recipe, portions) {
    let total = 0;
    recipe.ingredients.forEach(ing => {
        total += getIngredientCalories(ing, portions);
    });
    return total;
}

function getTotalNutrition(recipe, portions) {
    const total = { cal: 0, p: 0, f: 0, c: 0 };
    recipe.ingredients.forEach(ing => {
        const nut = getIngredientNutrition(ing, portions);
        total.cal += nut.cal;
        total.p += nut.p;
        total.f += nut.f;
        total.c += nut.c;
    });
    total.p = Math.round(total.p * 10) / 10;
    total.f = Math.round(total.f * 10) / 10;
    total.c = Math.round(total.c * 10) / 10;
    return total;
}

// ==================== 3. НАВИГАЦИЯ МЕЖДУ СТРАНИЦАМИ ====================

function showMainPage() {
    document.getElementById('mainPage').style.display = 'block';
    document.getElementById('recipePage').style.display = 'none';
    document.getElementById('headerTitle').textContent = '📖 Моя Книга Рецептов';
    renderRecipeGrid();
}

function showRecipePage(id) {
    const recipe = getRecipeById(id);
    if (!recipe) return;
    
    currentRecipeId = id;
    currentPortions = recipe.defaultPortions;
    
    document.getElementById('mainPage').style.display = 'none';
    document.getElementById('recipePage').style.display = 'block';
    document.getElementById('headerTitle').textContent = recipe.name;
    
    renderRecipePage(recipe);
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ==================== 4. ОТРИСОВКА ГЛАВНОЙ СТРАНИЦЫ ====================

function renderCategoryFilters() {
    const container = document.getElementById('categoryFilters');
    
    let html = '<button class="cat-btn active" data-cat="all">Все</button>';
    CATEGORIES.forEach(cat => {
        html += `<button class="cat-btn" data-cat="${cat}">${cat}</button>`;
    });
    container.innerHTML = html;

    container.querySelectorAll('.cat-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            container.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderRecipeGrid();
        });
    });
}

function renderRecipeGrid() {
    const container = document.getElementById('recipeGrid');
    const searchTerm = document.getElementById('searchInput').value.toLowerCase();
    const activeCatBtn = document.querySelector('#categoryFilters .cat-btn.active');
    const activeCategory = activeCatBtn ? activeCatBtn.dataset.cat : 'all';

    let filtered = RECIPES;
    
    if (activeCategory !== 'all') {
        filtered = filtered.filter(r => r.category === activeCategory);
    }
    
    if (searchTerm) {
        filtered = filtered.filter(recipe => {
            return recipe.name.toLowerCase().includes(searchTerm) ||
                   recipe.ingredients.some(i => i.name.toLowerCase().includes(searchTerm)) ||
                   recipe.description.toLowerCase().includes(searchTerm);
        });
    }
    
    if (filtered.length === 0) {
        container.innerHTML = '<p class="empty-message">Ничего не найдено 😔<br>Попробуйте изменить запрос</p>';
        return;
    }

    let html = '';
    filtered.forEach(recipe => {
        const calPerPortion = getTotalCalories(recipe, 1);
        const rating = recipe.rating || 0;
        const starsHtml = getStarsHtml(rating, false);
        
        html += `
            <div class="recipe-card" data-id="${recipe.id}">
                <div class="recipe-card-image">
                    <img src="${recipe.image}" alt="${recipe.name}" 
                         onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22200%22 height=%22150%22><rect fill=%22%23e2e8f0%22 width=%22200%22 height=%22150%22/><text fill=%22%2394a3b8%22 x=%2250%25%22 y=%2250%25%22 text-anchor=%22middle%22>🍽️</text></svg>'">
                </div>
                <div class="recipe-card-body">
                    <h3>${recipe.name}</h3>
                    <div class="recipe-card-stars">${starsHtml}</div>
                    <p class="recipe-card-meta">${recipe.category} • ${calPerPortion} ккал/порц.</p>
                </div>
            </div>
        `;
    });
    
    container.innerHTML = html;

    container.querySelectorAll('.recipe-card').forEach(card => {
        card.addEventListener('click', () => {
            const id = parseInt(card.dataset.id);
            showRecipePage(id);
        });
    });
}

// ==================== 5. ЗВЁЗДЫ РЕЙТИНГА ====================

function getStarsHtml(rating, interactive = false) {
    let html = '';
    for (let i = 1; i <= 5; i++) {
        if (i <= rating) {
            html += `<span class="rating-star filled${interactive ? '" data-star="' + i : ''}">★</span>`;
        } else {
            html += `<span class="rating-star${interactive ? '" data-star="' + i : ''}">☆</span>`;
        }
    }
    return html;
}

function renderRating(recipe) {
    const container = document.getElementById('rpRating');
    const rating = recipe.rating || 0;
    container.innerHTML = getStarsHtml(rating, true);
    
    container.querySelectorAll('.rating-star').forEach(star => {
        star.addEventListener('click', (e) => {
            const newRating = parseInt(e.target.dataset.star);
            recipe.rating = newRating;
            saveAllRecipesToStorage();
            renderRating(recipe);
            renderRecipeGrid();
        });
    });
}

// ==================== 6. ОТРИСОВКА СТРАНИЦЫ РЕЦЕПТА ====================

function renderRecipePage(recipe) {
    const nutrition = getTotalNutrition(recipe, currentPortions);
    const nutritionPerPortion = getTotalNutrition(recipe, 1);
    let totalWeight = 0;
    recipe.ingredients.forEach(ing => {
        totalWeight += getIngredientWeight(ing) * currentPortions;
    });
    const calPer100g = totalWeight > 0 ? Math.round((nutrition.cal / totalWeight) * 100) : 0;
    
    document.getElementById('rpImage').src = recipe.image || '';
    document.getElementById('rpImage').onerror = function() {
        this.src = 'data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22400%22 height=%22300%22><rect fill=%22%23e2e8f0%22 width=%22400%22 height=%22300%22/><text fill=%22%2394a3b8%22 x=%2250%25%22 y=%2250%25%22 text-anchor=%22middle%22>🍽️</text></svg>';
    };
    
    document.getElementById('rpName').textContent = recipe.name;
    document.getElementById('rpDesc').textContent = recipe.description;
    
    renderRating(recipe);
    
    document.getElementById('rpCal').textContent = nutritionPerPortion.cal;
    document.getElementById('rpP').textContent = nutritionPerPortion.p + 'г';
    document.getElementById('rpF').textContent = nutritionPerPortion.f + 'г';
    document.getElementById('rpC').textContent = nutritionPerPortion.c + 'г';
    document.getElementById('rpCal100').textContent = calPer100g;
    
    document.getElementById('rpPortionValue').textContent = currentPortions;
    
    let ingHTML = '';
    recipe.ingredients.forEach(ing => {
        const baseWeight = getIngredientWeight(ing);
        const scaledWeight = baseWeight * currentPortions;
        const nut = getIngredientNutrition(ing, currentPortions);
        const unitLabel = ing.weightPerUnit !== null ? `${ing.amount * currentPortions} шт` : 'г';
        const weightLabel = ing.weightPerUnit !== null ? `(~${scaledWeight}г)` : '';
        const productExists = !!getProductData(ing.name);
        const missingClass = !productExists ? 'ingredient-missing' : '';
        
        ingHTML += `
            <li class="${missingClass}">
                <div class="rp-ing-main">
                    <span class="rp-ing-name">${ing.name}${!productExists ? ' ⚠️' : ''}</span>
                    <span class="rp-ing-amount">${scaledWeight}г / ${unitLabel} ${weightLabel}</span>
                </div>
                <div class="rp-ing-nutrition">${nut.cal} ккал | Б:${nut.p} Ж:${nut.f} У:${nut.c}</div>
            </li>
        `;
    });
    document.getElementById('rpIngredients').innerHTML = ingHTML;
    
    let stepsHTML = '';
    recipe.steps.forEach((step, i) => {
        stepsHTML += `
            <li>
                <span class="step-number">${i + 1}</span>
                <span class="step-text">${step}</span>
            </li>
        `;
    });
    document.getElementById('rpSteps').innerHTML = stepsHTML;
    
    const inCart = cart.includes(recipe.id);
    const cartBtn = document.getElementById('rpToggleCart');
    cartBtn.textContent = inCart ? '🗑️ Убрать из корзины' : '🛒 Добавить в корзину';
    cartBtn.className = 'btn-cart-full ' + (inCart ? 'in-cart' : '');
}

// ==================== 7. УДАЛЕНИЕ РЕЦЕПТА ====================

function deleteRecipeFromPage() {
    if (!currentRecipeId) return;
    
    const recipe = getRecipeById(currentRecipeId);
    if (!recipe) return;
    
    if (!confirm(`Вы уверены, что хотите удалить рецепт "${recipe.name}"? Это действие нельзя отменить.`)) return;
    
    RECIPES = RECIPES.filter(r => r.id !== currentRecipeId);
    saveAllRecipesToStorage();
    
    cart = cart.filter(id => id !== currentRecipeId);
    updateCartDisplay();
    
    currentRecipeId = null;
    showMainPage();
}

// ==================== 8. КОРЗИНА ====================

function toggleCart(recipeId) {
    const index = cart.indexOf(recipeId);
    if (index > -1) {
        cart.splice(index, 1);
    } else {
        cart.push(recipeId);
    }
    updateCartDisplay();
    
    if (currentRecipeId === recipeId) {
        const recipe = getRecipeById(recipeId);
        if (recipe) renderRecipePage(recipe);
    }
}

function updateCartDisplay() {
    const countSpan = document.getElementById('cartCount');
    countSpan.textContent = cart.length;
    
    const cartBar = document.getElementById('cartBar');
    cartBar.style.display = cart.length > 0 ? 'flex' : 'none';
    
    renderCartPanel();
}

function renderCartPanel() {
    const cartItemsList = document.getElementById('cartItems');
    if (cart.length === 0) {
        cartItemsList.innerHTML = '<li class="empty-cart">Корзина пуста</li>';
        return;
    }
    
    const aggregated = {};
    
    cart.forEach(recipeId => {
        const recipe = getRecipeById(recipeId);
        if (!recipe) return;
        
        recipe.ingredients.forEach(ing => {
            const key = ing.name.toLowerCase();
            const baseWeight = getIngredientWeight(ing);
            const totalWeight = baseWeight * recipe.defaultPortions;
            
            if (!aggregated[key]) {
                aggregated[key] = {
                    name: ing.name,
                    totalWeight: 0,
                    pieces: 0,
                    weightPerUnit: ing.weightPerUnit,
                    unit: ing.unit,
                    amountPerPortion: ing.amount,
                    portions: recipe.defaultPortions
                };
            }
            
            aggregated[key].totalWeight += totalWeight;
            
            if ((ing.unit === 'шт' || (ing.weightPerUnit !== null)) && ing.weightPerUnit !== null) {
                aggregated[key].pieces += ing.amount * recipe.defaultPortions;
            } else if (ing.unit === 'шт') {
                // Если единица "шт", но weightPerUnit не указан в ингредиенте, смотрим в справочнике
                const product = getProductData(ing.name);
                if (product && product.unit === 'шт' && product.weightPerUnit) {
                    if (!aggregated[key].weightPerUnit) {
                        aggregated[key].weightPerUnit = product.weightPerUnit;
                    }
                    aggregated[key].pieces += ing.amount * recipe.defaultPortions;
                } else {
                    aggregated[key].pieces += ing.amount * recipe.defaultPortions;
                }
            }
        });
    });
    
    let html = '';
    for (const key in aggregated) {
        const item = aggregated[key];
        let displayText = '';
        
        if (item.unit === 'шт' || item.pieces > 0) {
            if (item.weightPerUnit || (getProductData(item.name) && getProductData(item.name).weightPerUnit)) {
                displayText = `${item.pieces} шт (~${Math.round(item.totalWeight)}г)`;
            } else {
                displayText = `${item.pieces} шт`;
            }
        } else if (item.unit === 'по вкусу') {
            displayText = 'по вкусу';
        } else if (item.unit === 'ст.л.') {
            const tbsp = item.totalWeight / 15;
            displayText = `${Math.round(tbsp * 10) / 10} ст.л.`;
        } else if (item.unit === 'ч.л.') {
            const tsp = item.totalWeight / 5;
            displayText = `${Math.round(tsp * 10) / 10} ч.л.`;
        } else if (item.unit === 'мл') {
            displayText = `${Math.round(item.totalWeight)} мл`;
        } else {
            displayText = `${Math.round(item.totalWeight)} г`;
        }
        
        html += `
            <li>
                <span class="cart-item-name">${item.name}</span>
                <span class="cart-item-amount">${displayText}</span>
            </li>
        `;
    }
    cartItemsList.innerHTML = html;
}

function copyCartToClipboard() {
    const items = document.querySelectorAll('#cartItems li');
    let text = '🛒 Список покупок:\n\n';
    items.forEach(item => {
        if (!item.classList.contains('empty-cart')) {
            text += `• ${item.querySelector('.cart-item-name').textContent} — ${item.querySelector('.cart-item-amount').textContent}\n`;
        }
    });
    
    navigator.clipboard.writeText(text).then(() => {
        const btn = document.getElementById('copyCartBtn');
        btn.textContent = '✅ Скопировано!';
        setTimeout(() => { btn.textContent = '📋 Скопировать список'; }, 2000);
    }).catch(() => {
        alert('Не удалось скопировать.');
    });
}

// ==================== 9. ЭКСПОРТ И ИМПОРТ ДАННЫХ ====================

function exportData() {
    const data = {
        recipes: RECIPES,
        products: PRODUCTS_DB,
        version: '1.0',
        exportDate: new Date().toISOString()
    };
    
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `cookbook-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function importData() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    
    input.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const data = JSON.parse(event.target.result);
                
                if (!data.recipes || !data.products) {
                    alert('Неверный формат файла. Ожидаются данные с рецептами и справочником продуктов.');
                    return;
                }
                
                const existingRecipes = RECIPES.length;
                const existingProducts = Object.keys(PRODUCTS_DB).length;
                const newRecipes = data.recipes.length;
                const newProducts = Object.keys(data.products).length;
                
                let message = `Вы собираетесь импортировать:\n• ${newRecipes} рецептов\n• ${newProducts} продуктов\n\n`;
                
                if (existingRecipes > 0 || existingProducts > 0) {
                    message += `Сейчас у вас: ${existingRecipes} рецептов и ${existingProducts} продуктов.\n`;
                    message += 'Выберите режим импорта:\n\n';
                    message += '«OK» — заменить все данные\n«Отмена» — объединить с текущими';
                } else {
                    message += 'Нажмите OK для импорта.';
                }
                
                if (existingRecipes > 0 || existingProducts > 0) {
                    if (confirm(message)) {
                        RECIPES = data.recipes;
                        PRODUCTS_DB = data.products;
                    } else {
                        data.recipes.forEach(recipe => {
                            const existing = RECIPES.find(r => r.id === recipe.id);
                            if (existing) {
                                Object.assign(existing, recipe);
                            } else {
                                RECIPES.push(recipe);
                            }
                        });
                        
                        for (const key in data.products) {
                            if (!PRODUCTS_DB[key]) {
                                PRODUCTS_DB[key] = data.products[key];
                            }
                        }
                    }
                } else {
                    if (confirm(message)) {
                        RECIPES = data.recipes;
                        PRODUCTS_DB = data.products;
                    }
                }
                
                saveAllRecipesToStorage();
                saveProductsToStorage();
                renderCategoryFilters();
                renderRecipeGrid();
                
                alert('Импорт завершён!');
                
            } catch (e) {
                alert('Ошибка при чтении файла: ' + e.message);
            }
        };
        reader.readAsText(file);
    });
    
    input.click();
}

// ==================== 10. ИНИЦИАЛИЗАЦИЯ ====================

function init() {
    loadProductsFromStorage();
    loadRecipesFromStorage();
    
    renderCategoryFilters();
    renderRecipeGrid();
    
    document.getElementById('searchInput').addEventListener('input', renderRecipeGrid);
    
    document.getElementById('headerTitle').addEventListener('click', showMainPage);
    document.getElementById('backToMainBtn').addEventListener('click', showMainPage);
    
    document.getElementById('addRecipeBtn').addEventListener('click', () => openEditor(null));
    document.getElementById('productsDbBtn').addEventListener('click', openProductsDb);
    document.getElementById('exportBtn').addEventListener('click', exportData);
    document.getElementById('importBtn').addEventListener('click', importData);
    
    document.getElementById('rpDecrease').addEventListener('click', () => {
        currentPortions = Math.max(1, currentPortions - 1);
        const recipe = getRecipeById(currentRecipeId);
        if (recipe) renderRecipePage(recipe);
    });
    document.getElementById('rpIncrease').addEventListener('click', () => {
        currentPortions = Math.min(50, currentPortions + 1);
        const recipe = getRecipeById(currentRecipeId);
        if (recipe) renderRecipePage(recipe);
    });
    document.getElementById('rpReset').addEventListener('click', () => {
        const recipe = getRecipeById(currentRecipeId);
        if (recipe) {
            currentPortions = recipe.defaultPortions;
            renderRecipePage(recipe);
        }
    });
    document.getElementById('rpToggleCart').addEventListener('click', () => {
        if (currentRecipeId) toggleCart(currentRecipeId);
    });
    document.getElementById('rpEdit').addEventListener('click', () => {
        if (currentRecipeId) openEditor(currentRecipeId);
    });
    document.getElementById('rpDelete').addEventListener('click', deleteRecipeFromPage);
    
    document.getElementById('openCartBtn').addEventListener('click', () => {
        document.getElementById('shoppingCart').style.display = 'block';
    });
    document.getElementById('closeCartBtn').addEventListener('click', () => {
        document.getElementById('shoppingCart').style.display = 'none';
    });
    document.getElementById('clearCartBtn').addEventListener('click', () => {
        cart = [];
        updateCartDisplay();
        document.getElementById('shoppingCart').style.display = 'none';
        if (currentRecipeId) {
            const recipe = getRecipeById(currentRecipeId);
            if (recipe) renderRecipePage(recipe);
        }
    });
    document.getElementById('copyCartBtn').addEventListener('click', copyCartToClipboard);
    
    updateCartDisplay();
}

document.addEventListener('DOMContentLoaded', init);