// js/editor.js

// ==================== СОСТОЯНИЕ РЕДАКТОРА ====================
let editingRecipeId = null;
let tempIngredients = [];
let tempSteps = [];
let activeAutocompleteIndex = -1;
let autocompleteResults = [];
let autocompleteTimer = null;
let currentAutocompleteInput = null;
let currentAutocompleteIngIndex = -1;
let selectedProductKey = null;

// ==================== ЗАГРУЗКА И СОХРАНЕНИЕ В LOCALSTORAGE ====================

function loadRecipesFromStorage() {
    const stored = localStorage.getItem('myCookbookRecipes');
    if (stored) {
        try {
            const parsed = JSON.parse(stored);
            parsed.forEach(recipe => {
                if (!RECIPES.find(r => r.id === recipe.id)) {
                    RECIPES.push(recipe);
                }
            });
        } catch (e) {
            console.error('Ошибка загрузки рецептов из localStorage:', e);
        }
    }
}

function loadProductsFromStorage() {
    const stored = localStorage.getItem('myCookbookProducts');
    if (stored) {
        try {
            const parsed = JSON.parse(stored);
            for (const key in parsed) {
                PRODUCTS_DB[key] = parsed[key];
            }
        } catch (e) {
            console.error('Ошибка загрузки продуктов из localStorage:', e);
        }
    }
}

function saveAllRecipesToStorage() {
    localStorage.setItem('myCookbookRecipes', JSON.stringify(RECIPES));
}

function saveProductsToStorage() {
    localStorage.setItem('myCookbookProducts', JSON.stringify(PRODUCTS_DB));
}

function generateNewId() {
    let maxId = 0;
    RECIPES.forEach(r => { if (r.id > maxId) maxId = r.id; });
    return maxId + 1;
}

// ==================== АВТОДОПОЛНЕНИЕ ИНГРЕДИЕНТОВ ====================

function getProductNames() {
    return Object.keys(PRODUCTS_DB).sort();
}

function searchProducts(query) {
    if (!query || query.trim().length < 1) return [];
    
    const q = query.toLowerCase().trim();
    const allProducts = getProductNames();
    const results = [];
    
    allProducts.forEach(productName => {
        const lowerName = productName.toLowerCase();
        let score = 0;
        
        if (lowerName === q) {
            score = 1000;
        } else if (lowerName.startsWith(q)) {
            score = 500;
        } else if (lowerName.includes(q)) {
            score = 300;
        } else {
            const nameWords = lowerName.split(/\s+/);
            const queryWords = q.split(/\s+/);
            let allWordsFound = true;
            let startsWithBonus = 0;
            
            for (const qWord of queryWords) {
                let wordFound = false;
                for (const nWord of nameWords) {
                    if (nWord === qWord) {
                        wordFound = true;
                        startsWithBonus += 100;
                        break;
                    }
                    if (nWord.startsWith(qWord)) {
                        wordFound = true;
                        startsWithBonus += 50;
                        break;
                    }
                    if (nWord.includes(qWord) && qWord.length >= 2) {
                        wordFound = true;
                        startsWithBonus += 20;
                        break;
                    }
                }
                if (!wordFound) {
                    allWordsFound = false;
                    break;
                }
            }
            
            if (allWordsFound && queryWords.length > 0) {
                score = 100 + startsWithBonus;
            }
        }
        
        if (score > 0) {
            results.push({ name: productName, score: score });
        }
    });
    
    results.sort((a, b) => b.score - a.score);
    return results.slice(0, 8).map(r => r.name);
}

function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function highlightMatch(text, query) {
    if (!query || query.trim().length === 0) return escapeHTML(text);
    
    const q = query.toLowerCase().trim();
    const lowerText = text.toLowerCase();
    
    let matchStart = lowerText.indexOf(q);
    if (matchStart === -1) {
        const words = q.split(/\s+/);
        for (const word of words) {
            matchStart = lowerText.indexOf(word);
            if (matchStart !== -1) break;
        }
    }
    
    if (matchStart !== -1) {
        const matchEnd = matchStart + q.length;
        return escapeHTML(text.substring(0, matchStart)) + 
               '<strong>' + escapeHTML(text.substring(matchStart, matchEnd)) + '</strong>' + 
               escapeHTML(text.substring(matchEnd));
    }
    
    return escapeHTML(text);
}

function createAutocompleteDropdown(inputElement, ingredientIndex) {
    removeAutocompleteDropdown();
    
    const query = inputElement.value.trim();
    if (!query || query.length < 1) return;
    
    const results = searchProducts(query);
    if (results.length === 0) return;
    
    currentAutocompleteInput = inputElement;
    currentAutocompleteIngIndex = ingredientIndex;
    autocompleteResults = results;
    activeAutocompleteIndex = -1;
    
    const dropdown = document.createElement('div');
    dropdown.className = 'autocomplete-dropdown';
    dropdown.id = 'autocompleteDropdown';
    
    results.forEach((productName, i) => {
        const product = PRODUCTS_DB[productName];
        if (!product) return;
        
        const item = document.createElement('div');
        item.className = 'autocomplete-item';
        item.dataset.index = i;
        
        const highlightedName = highlightMatch(productName, query);
        const unit = product.unit || 'г';
        const weightInfo = product.weightPerUnit ? ` | ~${product.weightPerUnit}г/шт` : '';
        
        item.innerHTML = `
            <span class="autocomplete-name">${highlightedName}</span>
            <span class="autocomplete-nutrition">${product.cal} ккал | ${unit}${weightInfo}</span>
        `;
        
        item.addEventListener('mousedown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            selectAutocompleteItem(i);
        });
        
        item.addEventListener('mouseenter', () => {
            dropdown.querySelectorAll('.autocomplete-item').forEach(el => el.classList.remove('active'));
            item.classList.add('active');
            activeAutocompleteIndex = i;
        });
        
        dropdown.appendChild(item);
    });
    
    const rect = inputElement.getBoundingClientRect();
    dropdown.style.position = 'fixed';
    dropdown.style.left = rect.left + 'px';
    dropdown.style.top = (rect.bottom + 4) + 'px';
    dropdown.style.width = Math.max(rect.width, 350) + 'px';
    
    document.body.appendChild(dropdown);
    
    setTimeout(() => {
        document.addEventListener('mousedown', closeAutocompleteOnClickOutside);
    }, 10);
}

function removeAutocompleteDropdown() {
    const dropdown = document.getElementById('autocompleteDropdown');
    if (dropdown) {
        dropdown.remove();
    }
    autocompleteResults = [];
    activeAutocompleteIndex = -1;
    currentAutocompleteInput = null;
    currentAutocompleteIngIndex = -1;
    document.removeEventListener('mousedown', closeAutocompleteOnClickOutside);
}

function closeAutocompleteOnClickOutside(e) {
    const dropdown = document.getElementById('autocompleteDropdown');
    if (!dropdown) return;
    if (dropdown.contains(e.target)) return;
    if (currentAutocompleteInput && e.target === currentAutocompleteInput) return;
    removeAutocompleteDropdown();
}

function selectAutocompleteItem(index) {
    if (index < 0 || index >= autocompleteResults.length) return;
    
    const productName = autocompleteResults[index];
    const product = PRODUCTS_DB[productName];
    
    if (!product) return;
    
    if (currentAutocompleteIngIndex >= 0 && currentAutocompleteIngIndex < tempIngredients.length) {
        tempIngredients[currentAutocompleteIngIndex].name = productName;
        tempIngredients[currentAutocompleteIngIndex].unit = product.unit || 'г';
        tempIngredients[currentAutocompleteIngIndex].weightPerUnit = product.weightPerUnit || null;
    }
    
    if (currentAutocompleteInput) {
        currentAutocompleteInput.value = productName;
    }
    
    refreshIngredientsFields();
    removeAutocompleteDropdown();
}

function navigateAutocomplete(e, inputElement, ingredientIndex) {
    const dropdown = document.getElementById('autocompleteDropdown');
    if (!dropdown || autocompleteResults.length === 0) return;
    
    currentAutocompleteInput = inputElement;
    currentAutocompleteIngIndex = ingredientIndex;
    
    const items = dropdown.querySelectorAll('.autocomplete-item');
    
    if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeAutocompleteIndex = Math.min(activeAutocompleteIndex + 1, autocompleteResults.length - 1);
        updateAutocompleteHighlight(items);
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (activeAutocompleteIndex <= 0) {
            activeAutocompleteIndex = autocompleteResults.length - 1;
        } else {
            activeAutocompleteIndex = Math.max(activeAutocompleteIndex - 1, 0);
        }
        updateAutocompleteHighlight(items);
    } else if (e.key === 'Enter') {
        e.preventDefault();
        if (activeAutocompleteIndex >= 0 && activeAutocompleteIndex < autocompleteResults.length) {
            selectAutocompleteItem(activeAutocompleteIndex);
        } else if (autocompleteResults.length === 1) {
            selectAutocompleteItem(0);
        }
    } else if (e.key === 'Escape') {
        e.preventDefault();
        removeAutocompleteDropdown();
    } else if (e.key === 'Tab') {
        if (activeAutocompleteIndex >= 0) {
            e.preventDefault();
            selectAutocompleteItem(activeAutocompleteIndex);
        }
    }
}

function updateAutocompleteHighlight(items) {
    items.forEach((item, i) => {
        item.classList.toggle('active', i === activeAutocompleteIndex);
        if (i === activeAutocompleteIndex) {
            item.scrollIntoView({ block: 'nearest' });
        }
    });
}

// ==================== ОТРИСОВКА РЕДАКТОРА РЕЦЕПТА ====================

function openEditor(recipeId = null) {
    editingRecipeId = recipeId;
    removeAutocompleteDropdown();
    
    const existingModal = document.getElementById('editorModal');
    if (existingModal) existingModal.remove();
    
    const modal = document.createElement('div');
    modal.id = 'editorModal';
    modal.className = 'modal-overlay';
    
    let recipe = null;
    let title = 'Новый рецепт';
    
    if (recipeId) {
        recipe = getRecipeById(recipeId);
        if (recipe) {
            title = 'Редактировать рецепт';
            tempIngredients = JSON.parse(JSON.stringify(recipe.ingredients));
            tempSteps = [...recipe.steps];
        }
    } else {
        tempIngredients = [{ name: '', amount: 0, unit: 'г', weightPerUnit: null }];
        tempSteps = [''];
    }
    
    const categoryOptions = CATEGORIES.map(cat => 
        `<option value="${cat}" ${recipe && recipe.category === cat ? 'selected' : ''}>${cat}</option>`
    ).join('');
    
    modal.innerHTML = `
        <div class="modal-content modal-editor-wide">
            <div class="modal-header">
                <h2>✏️ ${title}</h2>
                <button id="closeEditorBtn" class="btn-close">✕</button>
            </div>
            <div class="modal-body-editor">
                <div class="editor-top-row">
                    <div class="editor-field editor-field-name">
                        <label>Название</label>
                        <input type="text" id="recipeName" value="${recipe ? recipe.name : ''}" placeholder="Название рецепта">
                    </div>
                    <div class="editor-field editor-field-cat">
                        <label>Категория</label>
                        <select id="recipeCategory">
                            <option value="">-- Выбрать --</option>
                            ${categoryOptions}
                        </select>
                    </div>
                    <div class="editor-field editor-field-portions">
                        <label>Порций</label>
                        <input type="number" id="recipePortions" value="${recipe ? recipe.defaultPortions : 4}" min="1" max="50">
                    </div>
                </div>
                
                <div class="editor-top-row">
                    <div class="editor-field editor-field-desc">
                        <label>Описание</label>
                        <input type="text" id="recipeDesc" value="${recipe ? recipe.description : ''}" placeholder="Краткое описание">
                    </div>
                    <div class="editor-field editor-field-img">
                        <label>Изображение</label>
                        <input type="text" id="recipeImage" value="${recipe ? recipe.image : ''}" placeholder="URL или путь к файлу">
                    </div>
                </div>
                
                <div class="editor-columns">
                    <div class="editor-col">
                        <div class="section-header">
                            <label>🥕 Ингредиенты</label>
                            <button type="button" id="addIngredientBtn" class="btn-small btn-add">+</button>
                        </div>
                        <div class="editor-scroll-area" id="ingredientsContainer">
                            ${renderIngredientsFields()}
                        </div>
                        <div class="autocomplete-hint">
                            💡 Вводите название — появятся подсказки. Единицы измерения и вес подставятся из справочника автоматически.
                        </div>
                    </div>
                    
                    <div class="editor-col">
                        <div class="section-header">
                            <label>📝 Шаги</label>
                            <button type="button" id="addStepBtn" class="btn-small btn-add">+</button>
                        </div>
                        <div class="editor-scroll-area" id="stepsContainer">
                            ${renderStepsFields()}
                        </div>
                    </div>
                </div>
            </div>
            <div class="modal-footer">
                ${recipeId ? '<button id="deleteRecipeBtn" class="btn-danger">🗑️ Удалить</button>' : ''}
                <button id="cancelEditorBtn" class="btn-secondary">Отмена</button>
                <button id="saveRecipeBtn" class="btn-primary">💾 Сохранить</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    document.body.style.overflow = 'hidden';
    
    document.getElementById('closeEditorBtn').addEventListener('click', closeEditor);
    document.getElementById('cancelEditorBtn').addEventListener('click', closeEditor);
    document.getElementById('saveRecipeBtn').addEventListener('click', saveRecipe);
    
    document.getElementById('addIngredientBtn').addEventListener('click', () => {
        removeAutocompleteDropdown();
        tempIngredients.push({ name: '', amount: 0, unit: 'г', weightPerUnit: null });
        refreshIngredientsFields();
    });
    
    document.getElementById('addStepBtn').addEventListener('click', () => {
        removeAutocompleteDropdown();
        tempSteps.push('');
        refreshStepsFields();
    });
    
    if (recipeId) {
        document.getElementById('deleteRecipeBtn').addEventListener('click', () => deleteRecipe(recipeId));
    }
    
    modal.addEventListener('mousedown', (e) => {
        if (e.target === modal) {
            removeAutocompleteDropdown();
        }
    });
    
    setTimeout(() => {
        bindIngredientEvents();
        bindStepEvents();
    }, 0);
}

function renderIngredientsFields() {
    return tempIngredients.map((ing, i) => {
        const product = getProductData(ing.name);
        const nutritionInfo = product ? 
            `<span class="ing-product-nutrition">${product.cal} ккал | Б:${product.p} Ж:${product.f} У:${product.c}</span>` : 
            (ing.name ? '<span class="ing-product-missing">Нет в справочнике ⚠️</span>' : '');
        
        return `
        <div class="ingredient-row" data-index="${i}">
            <div class="ing-name-wrapper">
                <input type="text" class="ing-name" value="${ing.name}" placeholder="Продукт" autocomplete="off">
                ${nutritionInfo}
            </div>
            <div class="ing-controls">
                <input type="number" class="ing-amount" value="${ing.amount}" placeholder="0" min="0" step="any">
                <select class="ing-unit">
                    <option value="г" ${ing.unit === 'г' ? 'selected' : ''}>г</option>
                    <option value="шт" ${ing.unit === 'шт' ? 'selected' : ''}>шт</option>
                    <option value="мл" ${ing.unit === 'мл' ? 'selected' : ''}>мл</option>
                    <option value="ст.л." ${ing.unit === 'ст.л.' ? 'selected' : ''}>ст.л.</option>
                    <option value="ч.л." ${ing.unit === 'ч.л.' ? 'selected' : ''}>ч.л.</option>
                    <option value="по вкусу" ${ing.unit === 'по вкусу' ? 'selected' : ''}>по вкусу</option>
                </select>
                <input type="number" class="ing-weight" value="${ing.weightPerUnit || ''}" placeholder="г/шт" title="Вес одной штуки в граммах">
                <button type="button" class="btn-remove-ing" title="Удалить">✕</button>
            </div>
        </div>
        `;
    }).join('');
}

function renderStepsFields() {
    return tempSteps.map((step, i) => `
        <div class="step-row" data-index="${i}">
            <span class="step-number">${i + 1}</span>
            <textarea class="step-textarea" rows="2" placeholder="Опишите шаг...">${step}</textarea>
            <button type="button" class="btn-remove-step" title="Удалить">✕</button>
        </div>
    `).join('');
}

function refreshIngredientsFields() {
    const container = document.getElementById('ingredientsContainer');
    if (container) {
        container.innerHTML = renderIngredientsFields();
        bindIngredientEvents();
        container.scrollTop = container.scrollHeight;
    }
}

function refreshStepsFields() {
    const container = document.getElementById('stepsContainer');
    if (container) {
        container.innerHTML = renderStepsFields();
        bindStepEvents();
        container.scrollTop = container.scrollHeight;
    }
}

function bindIngredientEvents() {
    document.querySelectorAll('.ingredient-row').forEach(row => {
        const index = parseInt(row.dataset.index);
        
        const nameInput = row.querySelector('.ing-name');
        const amountInput = row.querySelector('.ing-amount');
        const unitSelect = row.querySelector('.ing-unit');
        const weightInput = row.querySelector('.ing-weight');
        const removeBtn = row.querySelector('.btn-remove-ing');
        
        if (nameInput) {
            nameInput.addEventListener('input', (e) => {
                tempIngredients[index].name = e.target.value;
                
                if (autocompleteTimer) clearTimeout(autocompleteTimer);
                
                const value = e.target.value.trim();
                if (value.length >= 1) {
                    autocompleteTimer = setTimeout(() => {
                        createAutocompleteDropdown(e.target, index);
                    }, 200);
                } else {
                    removeAutocompleteDropdown();
                }
            });
            
            nameInput.addEventListener('keydown', (e) => {
                if (['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Tab'].includes(e.key)) {
                    navigateAutocomplete(e, nameInput, index);
                }
            });
            
            nameInput.addEventListener('blur', () => {
                if (autocompleteTimer) clearTimeout(autocompleteTimer);
                setTimeout(() => {
                    const dropdown = document.getElementById('autocompleteDropdown');
                    const activeElement = document.activeElement;
                    if (dropdown && (!activeElement || !dropdown.contains(activeElement)) && 
                        activeElement !== currentAutocompleteInput) {
                        removeAutocompleteDropdown();
                    }
                }, 200);
            });
            
            nameInput.addEventListener('focus', (e) => {
                const value = e.target.value.trim();
                if (value.length >= 1) {
                    if (autocompleteTimer) clearTimeout(autocompleteTimer);
                    autocompleteTimer = setTimeout(() => {
                        createAutocompleteDropdown(e.target, index);
                    }, 100);
                }
            });
        }
        
        if (amountInput) {
            amountInput.addEventListener('input', (e) => {
                tempIngredients[index].amount = parseFloat(e.target.value) || 0;
            });
        }
        if (unitSelect) {
            unitSelect.addEventListener('change', (e) => {
                tempIngredients[index].unit = e.target.value;
            });
        }
        if (weightInput) {
            weightInput.addEventListener('input', (e) => {
                const val = e.target.value;
                tempIngredients[index].weightPerUnit = val ? parseFloat(val) : null;
            });
        }
        if (removeBtn) {
            removeBtn.addEventListener('click', () => {
                removeAutocompleteDropdown();
                tempIngredients.splice(index, 1);
                if (tempIngredients.length === 0) {
                    tempIngredients.push({ name: '', amount: 0, unit: 'г', weightPerUnit: null });
                }
                refreshIngredientsFields();
            });
        }
    });
}

function bindStepEvents() {
    document.querySelectorAll('.step-row').forEach(row => {
        const index = parseInt(row.dataset.index);
        
        const textarea = row.querySelector('.step-textarea');
        const removeBtn = row.querySelector('.btn-remove-step');
        
        if (textarea) {
            textarea.addEventListener('input', (e) => {
                tempSteps[index] = e.target.value;
            });
        }
        if (removeBtn) {
            removeBtn.addEventListener('click', () => {
                tempSteps.splice(index, 1);
                if (tempSteps.length === 0) {
                    tempSteps.push('');
                }
                refreshStepsFields();
            });
        }
    });
}

// ==================== СОХРАНЕНИЕ И УДАЛЕНИЕ РЕЦЕПТА ====================

function saveRecipe() {
    removeAutocompleteDropdown();
    
    const name = document.getElementById('recipeName').value.trim();
    if (!name) {
        alert('Введите название рецепта!');
        return;
    }
    
    const category = document.getElementById('recipeCategory').value;
    if (!category) {
        alert('Выберите категорию!');
        return;
    }
    
    const recipeData = {
        id: editingRecipeId || generateNewId(),
        name: name,
        image: document.getElementById('recipeImage').value.trim() || '',
        category: category,
        description: document.getElementById('recipeDesc').value.trim(),
        defaultPortions: parseInt(document.getElementById('recipePortions').value) || 4,
        rating: (editingRecipeId && getRecipeById(editingRecipeId)) ? getRecipeById(editingRecipeId).rating || 0 : 0,
        ingredients: tempIngredients
            .filter(ing => ing.name.trim() !== '')
            .map(ing => ({
                name: ing.name.trim(),
                amount: ing.amount || 0,
                unit: ing.unit,
                weightPerUnit: ing.weightPerUnit || null
            })),
        steps: tempSteps.filter(step => step.trim() !== '')
    };
    
    if (recipeData.ingredients.length === 0) {
        alert('Добавьте хотя бы один ингредиент!');
        return;
    }
    
    if (editingRecipeId) {
        const index = RECIPES.findIndex(r => r.id === editingRecipeId);
        if (index > -1) {
            RECIPES[index] = recipeData;
        }
    } else {
        RECIPES.push(recipeData);
    }
    
    saveAllRecipesToStorage();
    closeEditor();
    renderCategoryFilters();
    renderRecipeGrid();
    
    if (currentRecipeId === recipeData.id) {
        openRecipe(recipeData.id);
    }
}

function deleteRecipe(id) {
    if (!confirm('Вы уверены, что хотите удалить этот рецепт? Это действие нельзя отменить.')) return;
    
    RECIPES = RECIPES.filter(r => r.id !== id);
    saveAllRecipesToStorage();
    
    if (currentRecipeId === id) {
        closeDetail();
    }
    
    closeEditor();
    renderCategoryFilters();
    renderRecipeGrid();
}

function closeEditor() {
    removeAutocompleteDropdown();
    if (autocompleteTimer) clearTimeout(autocompleteTimer);
    const modal = document.getElementById('editorModal');
    if (modal) modal.remove();
    document.body.style.overflow = '';
    editingRecipeId = null;
}

// ==================== РЕДАКТОР СПРАВОЧНИКА ПРОДУКТОВ ====================

function openProductsDb() {
    const existingModal = document.getElementById('editorModal');
    if (existingModal) existingModal.remove();
    removeAutocompleteDropdown();
    
    selectedProductKey = null;
    
    const modal = document.createElement('div');
    modal.id = 'editorModal';
    modal.className = 'modal-overlay';
    
    const productKeys = Object.keys(PRODUCTS_DB).sort();
    
    let productsListHTML = '';
    if (productKeys.length === 0) {
        productsListHTML = '<p class="empty-message">Справочник пуст.<br>Нажмите «Новый продукт» чтобы добавить.</p>';
    } else {
        productsListHTML = productKeys.map(key => {
            const p = PRODUCTS_DB[key];
            const unit = p.unit || 'г';
            const weightInfo = p.weightPerUnit ? ` | ~${p.weightPerUnit}г/шт` : '';
            const activeClass = selectedProductKey === key ? 'active' : '';
            return `
                <div class="product-db-row product-list-item ${activeClass}" data-key="${key}">
                    <div class="product-db-info">
                        <span class="product-db-name">${key}</span>
                        <span class="product-db-nutrition">
                            ${unit}${weightInfo} | ${p.cal} ккал
                        </span>
                    </div>
                </div>
            `;
        }).join('');
    }
    
    modal.innerHTML = `
        <div class="modal-content modal-products-wide">
            <div class="modal-header">
                <h2>📊 Справочник продуктов</h2>
                <button id="closeProductDbBtn" class="btn-close">✕</button>
            </div>
            <div class="modal-body-products">
                <div class="products-list-panel">
                    <div class="products-search-bar">
                        <input type="text" id="productSearchInput" placeholder="🔍 Поиск продукта...">
                    </div>
                    <button id="newProductBtn" class="btn-add-recipe" style="width:100%;margin-bottom:12px;">+ Новый продукт</button>
                    <div class="products-scroll-list" id="productsList">
                        ${productsListHTML}
                    </div>
                </div>
                
                <div class="products-form-panel" id="productFormPanel">
                    <div id="productFormPlaceholder" class="product-form-placeholder">
                        <p>👈 Выберите продукт из списка или нажмите «Новый продукт»</p>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    document.body.style.overflow = 'hidden';
    
    document.getElementById('closeProductDbBtn').addEventListener('click', closeProductsDb);
    document.getElementById('newProductBtn').addEventListener('click', () => {
        selectedProductKey = null;
        renderProductForm(null);
        highlightSelectedInList();
    });
    
    document.getElementById('productSearchInput').addEventListener('input', (e) => {
        filterProductsList(e.target.value);
    });
    
    document.querySelectorAll('.product-list-item').forEach(item => {
        item.addEventListener('click', () => {
            const key = item.dataset.key;
            selectedProductKey = key;
            renderProductForm(key);
            highlightSelectedInList();
        });
    });
}

function filterProductsList(query) {
    const items = document.querySelectorAll('.product-list-item');
    const q = query.toLowerCase().trim();
    
    items.forEach(item => {
        const key = item.dataset.key;
        if (!q || key.includes(q)) {
            item.style.display = 'flex';
        } else {
            item.style.display = 'none';
        }
    });
}

function highlightSelectedInList() {
    document.querySelectorAll('.product-list-item').forEach(item => {
        item.classList.toggle('active', item.dataset.key === selectedProductKey);
    });
}

function renderProductForm(productKey) {
    const panel = document.getElementById('productFormPanel');
    const isEditing = productKey !== null;
    const product = isEditing ? PRODUCTS_DB[productKey] : { cal: 0, p: 0, f: 0, c: 0, unit: 'г', weightPerUnit: null };
    const name = isEditing ? productKey : '';
    
    panel.innerHTML = `
        <div class="product-edit-form">
            <h3>${isEditing ? 'Редактирование' : 'Новый продукт'}</h3>
            
            <label>Название продукта</label>
            <input type="text" id="productNameInput" value="${name}" placeholder="Например: киви" ${isEditing ? 'readonly' : ''}>
            ${isEditing ? '<small style="color:#64748b;display:block;margin-bottom:8px;">Название нельзя изменить</small>' : '<small style="color:#64748b;display:block;margin-bottom:8px;">Строчные буквы, например: куриное филе</small>'}
            
            <div class="product-form-row">
                <div class="product-form-field">
                    <label>Единица измерения</label>
                    <select id="productUnitInput">
                        <option value="г" ${product.unit === 'г' ? 'selected' : ''}>граммы (г)</option>
                        <option value="шт" ${product.unit === 'шт' ? 'selected' : ''}>штуки (шт)</option>
                        <option value="мл" ${product.unit === 'мл' ? 'selected' : ''}>миллилитры (мл)</option>
                        <option value="ст.л." ${product.unit === 'ст.л.' ? 'selected' : ''}>ст. ложки</option>
                        <option value="ч.л." ${product.unit === 'ч.л.' ? 'selected' : ''}>ч. ложки</option>
                    </select>
                </div>
                <div class="product-form-field" id="weightPerUnitField" style="display:${product.unit === 'шт' ? 'block' : 'none'};">
                    <label>Вес 1 шт (г)</label>
                    <input type="number" id="productWeightInput" value="${product.weightPerUnit || ''}" min="0" step="any" placeholder="75">
                </div>
            </div>
            
            <label>Калорийность (ккал на 100г)</label>
            <input type="number" id="productCalInput" value="${product.cal}" min="0" step="any" placeholder="0">
            
            <label>Белки (г на 100г)</label>
            <input type="number" id="productPInput" value="${product.p}" min="0" step="any" placeholder="0">
            
            <label>Жиры (г на 100г)</label>
            <input type="number" id="productFInput" value="${product.f}" min="0" step="any" placeholder="0">
            
            <label>Углеводы (г на 100г)</label>
            <input type="number" id="productCInput" value="${product.c}" min="0" step="any" placeholder="0">
            
            <div class="product-form-buttons">
                ${isEditing ? '<button id="deleteProductFromFormBtn" class="btn-danger" style="margin-right:auto;">🗑️ Удалить</button>' : ''}
                <button id="cancelProductFormBtn" class="btn-secondary">Отмена</button>
                <button id="saveProductBtn" class="btn-primary">💾 Сохранить</button>
            </div>
        </div>
    `;
    
    document.getElementById('productUnitInput').addEventListener('change', (e) => {
        const weightField = document.getElementById('weightPerUnitField');
        weightField.style.display = e.target.value === 'шт' ? 'block' : 'none';
    });
    
    document.getElementById('cancelProductFormBtn').addEventListener('click', () => {
        selectedProductKey = null;
        document.getElementById('productFormPanel').innerHTML = `
            <div id="productFormPlaceholder" class="product-form-placeholder">
                <p>👈 Выберите продукт из списка или нажмите «Новый продукт»</p>
            </div>
        `;
        highlightSelectedInList();
    });
    
    document.getElementById('saveProductBtn').addEventListener('click', () => {
        saveProductFromForm(productKey);
    });
    
    if (isEditing) {
        document.getElementById('deleteProductFromFormBtn').addEventListener('click', () => {
            deleteProductFromForm(productKey);
        });
    }
}

function saveProductFromForm(oldKey) {
    const name = document.getElementById('productNameInput').value.trim().toLowerCase();
    const unit = document.getElementById('productUnitInput').value;
    const weightPerUnit = unit === 'шт' ? (parseFloat(document.getElementById('productWeightInput').value) || null) : null;
    const cal = parseFloat(document.getElementById('productCalInput').value) || 0;
    const p = parseFloat(document.getElementById('productPInput').value) || 0;
    const f = parseFloat(document.getElementById('productFInput').value) || 0;
    const c = parseFloat(document.getElementById('productCInput').value) || 0;
    
    if (!name) {
        alert('Введите название продукта!');
        return;
    }
    
    if (unit === 'шт' && !weightPerUnit) {
        alert('Для продуктов в штуках нужно указать средний вес одной штуки!');
        return;
    }
    
    if (!oldKey && PRODUCTS_DB[name]) {
        if (!confirm(`Продукт "${name}" уже существует. Перезаписать его данные?`)) {
            return;
        }
    }
    
    if (oldKey && oldKey !== name) {
        delete PRODUCTS_DB[oldKey];
    }
    
    PRODUCTS_DB[name] = { cal, p, f, c, unit, weightPerUnit };
    saveProductsToStorage();
    
    refreshProductsListPanel();
    selectedProductKey = name;
    highlightSelectedInList();
    renderProductForm(name);
    
    if (currentRecipeId) {
        const recipe = getRecipeById(currentRecipeId);
        if (recipe) renderRecipePage(recipe);
    }
}

function deleteProductFromForm(key) {
    if (!confirm(`Удалить продукт "${key}" из справочника? Во всех рецептах его калорийность станет 0.`)) return;
    
    delete PRODUCTS_DB[key];
    saveProductsToStorage();
    
    selectedProductKey = null;
    refreshProductsListPanel();
    document.getElementById('productFormPanel').innerHTML = `
        <div id="productFormPlaceholder" class="product-form-placeholder">
            <p>👈 Выберите продукт из списка или нажмите «Новый продукт»</p>
        </div>
    `;
    
    if (currentRecipeId) {
        const recipe = getRecipeById(currentRecipeId);
        if (recipe) renderRecipePage(recipe);
    }
}

function refreshProductsListPanel() {
    const container = document.getElementById('productsList');
    if (!container) return;
    
    const productKeys = Object.keys(PRODUCTS_DB).sort();
    
    if (productKeys.length === 0) {
        container.innerHTML = '<p class="empty-message">Справочник пуст.<br>Нажмите «Новый продукт» чтобы добавить.</p>';
        return;
    }
    
    container.innerHTML = productKeys.map(key => {
        const p = PRODUCTS_DB[key];
        const unit = p.unit || 'г';
        const weightInfo = p.weightPerUnit ? ` | ~${p.weightPerUnit}г/шт` : '';
        const activeClass = selectedProductKey === key ? 'active' : '';
        return `
            <div class="product-db-row product-list-item ${activeClass}" data-key="${key}">
                <div class="product-db-info">
                    <span class="product-db-name">${key}</span>
                    <span class="product-db-nutrition">
                        ${unit}${weightInfo} | ${p.cal} ккал
                    </span>
                </div>
            </div>
        `;
    }).join('');
    
    document.querySelectorAll('.product-list-item').forEach(item => {
        item.addEventListener('click', () => {
            const key = item.dataset.key;
            selectedProductKey = key;
            renderProductForm(key);
            highlightSelectedInList();
        });
    });
}

function closeProductsDb() {
    const modal = document.getElementById('editorModal');
    if (modal) modal.remove();
    document.body.style.overflow = '';
    selectedProductKey = null;
    renderRecipeGrid();
}