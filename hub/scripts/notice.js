        const MASTER_SPREADSHEET_ID = '1vfSO8NP0p1um-ueMspk4ekPtsEZKSfKwrvgh54SK70c';
        const MASTER_DATA_URL = `https://docs.google.com/spreadsheets/d/${MASTER_SPREADSHEET_ID}/gviz/tq?tqx=out:csv`;

        let masterRows = [];
        let uniqueStatesInOrder = [];
        let selectedState = null;
        let childSheetCache = new Map();

        const dropdown = document.getElementById('dropdownOptions');
        const selectTrigger = document.getElementById('selectTrigger');
        const selectedStateSpan = document.getElementById('selectedStateName');
        const cardsSection = document.getElementById('cardsSection');

        function parseCSV(csvText) {
            const rows = [];
            let currentRow = [];
            let currentField = '';
            let insideQuotes = false;
            let i = 0;
            const len = csvText.length;
            
            while (i < len) {
                const ch = csvText[i];
                const nextCh = csvText[i+1];
                
                if (ch === '"') {
                    if (insideQuotes && nextCh === '"') {
                        currentField += '"';
                        i++;
                    } else {
                        insideQuotes = !insideQuotes;
                    }
                } else if (ch === ',' && !insideQuotes) {
                    currentRow.push(currentField);
                    currentField = '';
                } else if ((ch === '\n' || (ch === '\r' && nextCh === '\n')) && !insideQuotes) {
                    currentRow.push(currentField);
                    if (currentRow.length > 0) rows.push(currentRow);
                    currentRow = [];
                    currentField = '';
                    if (ch === '\r') i++;
                } else if (ch === '\r' && !insideQuotes) {
                    currentRow.push(currentField);
                    if (currentRow.length > 0) rows.push(currentRow);
                    currentRow = [];
                    currentField = '';
                } else {
                    currentField += ch;
                }
                i++;
            }
            
            if (currentField !== '' || currentRow.length > 0) {
                currentRow.push(currentField);
                if (currentRow.length > 0) rows.push(currentRow);
            }
            
            return rows.map(row => row.map(cell => {
                let cleaned = String(cell).trim();
                if (cleaned.startsWith('"') && cleaned.endsWith('"')) {
                    cleaned = cleaned.slice(1, -1).replace(/""/g, '"');
                }
                return cleaned;
            }));
        }

        function formatDateToDMY(dateObj) {
            if (!dateObj || isNaN(dateObj.getTime())) return null;
            const day = String(dateObj.getDate()).padStart(2, '0');
            const month = String(dateObj.getMonth() + 1).padStart(2, '0');
            const year = dateObj.getFullYear();
            return `${day}/${month}/${year}`;
        }

        function parseDateFlexible(dateStr) {
            if (!dateStr || dateStr === '—' || dateStr === '') return null;
            let cleaned = String(dateStr).trim();
            let d = new Date(cleaned);
            if (!isNaN(d.getTime())) return d;
            
            const parts = cleaned.split(/[-/]/);
            if (parts.length === 3) {
                let year = parseInt(parts[2]);
                let month = parseInt(parts[1]) - 1;
                let day = parseInt(parts[0]);
                if (year < 100) year += 2000;
                let d2 = new Date(year, month, day);
                if (!isNaN(d2.getTime())) return d2;
            }
            return null;
        }

        function isNonEmptyContent(value) {
            if (!value || value === '—' || value === '' || value === 'null') return false;
            return String(value).trim() !== '';
        }

        function isValidImageUrl(url) {
            if (!url || typeof url !== 'string') return false;
            const trimmed = url.trim();
            if (!trimmed) return false;
            const lower = trimmed.toLowerCase();
            
            const imageExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.svg'];
            const hasImageExtension = imageExtensions.some(ext => lower.endsWith(ext));
            
            const isGoogleDriveImage = lower.includes('lh3.googleusercontent.com/d/') || 
                                      lower.includes('drive.google.com/uc') ||
                                      lower.includes('googleusercontent.com');
            
            return (lower.startsWith('http://') || lower.startsWith('https://')) && 
                   (hasImageExtension || isGoogleDriveImage);
        }

        async function fetchMasterSheet() {
            try {
                const response = await fetch(MASTER_DATA_URL);
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const csvText = await response.text();
                const parsed = parseCSV(csvText);
                if (parsed.length < 2) throw new Error('Master sheet insufficient data');
                
                const tempRows = [];
                const seenStates = new Set();
                
                for (let idx = 1; idx < parsed.length; idx++) {
                    const row = parsed[idx];
                    let state = (row.length >= 2) ? row[1] : '';
                    let linkedId = (row.length >= 3) ? row[2] : '';
                    
                    if (!state || state === '' || state.toLowerCase() === 'null' || state === 'STATE') continue;
                    
                    linkedId = linkedId ? linkedId.trim() : null;
                    if (linkedId === '' || linkedId.toLowerCase() === 'null') linkedId = null;
                    
                    if (linkedId) {
                        tempRows.push({ state: state, linkedSheetId: linkedId });
                        if (!seenStates.has(state)) {
                            seenStates.add(state);
                            uniqueStatesInOrder.push(state);
                        }
                    }
                }
                masterRows = tempRows;
                renderDropdownInOrder();
            } catch (err) {
                console.error(err);
                dropdown.innerHTML = `<li class="dropdown-option" style="justify-content:center;">⚠️ Failed to load hubs</li>`;
            }
        }

        function renderDropdownInOrder() {
            if (!dropdown) return;
            let optionsHtml = '';
            for (let state of uniqueStatesInOrder) {
                optionsHtml += `
                    <li class="dropdown-option" data-state-value="${escapeHtml(state)}">
                        <span class="option-title">${escapeHtml(state)}</span>
                        <span class="option-badge"><i class="fas fa-map-pin"></i> hub</span>
                    </li>
                `;
            }
            dropdown.innerHTML = optionsHtml;
            
            document.querySelectorAll('.dropdown-option[data-state-value]').forEach(opt => {
                opt.removeEventListener('click', handleOptionClick);
                opt.addEventListener('click', handleOptionClick);
            });
        }

        function handleOptionClick(e) {
            const val = e.currentTarget.getAttribute('data-state-value');
            closeDropdown();
            selectedState = val;
            selectedStateSpan.innerHTML = escapeHtml(val);
            loadDataForState(val);
        }

        async function fetchChildSheet(sheetId) {
            if (childSheetCache.has(sheetId)) return childSheetCache.get(sheetId);
            
            try {
                const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv`;
                const resp = await fetch(url);
                if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
                const csvText = await resp.text();
                const parsedRows = parseCSV(csvText);
                
                const dataRows = [];
                for (let r = 1; r < parsedRows.length; r++) {
                    const rowCells = parsedRows[r];
                    if (rowCells.length === 0 || (rowCells.length === 1 && rowCells[0] === '')) continue;
                    
                    const rowObj = {};
                    for (let colIdx = 0; colIdx < 10; colIdx++) {
                        const colKey = `col${colIdx + 1}`;
                        const cellValue = (colIdx < rowCells.length && rowCells[colIdx] !== undefined) ? rowCells[colIdx] : '';
                        rowObj[colKey] = cellValue;
                    }
                    
                    const hasTitle = isNonEmptyContent(rowObj.col2);
                    const hasSummary = isNonEmptyContent(rowObj.col3);
                    
                    if (hasTitle || hasSummary) {
                        dataRows.push(rowObj);
                    }
                }
                
                const result = { rows: dataRows, error: false };
                childSheetCache.set(sheetId, result);
                return result;
            } catch (err) {
                console.warn(`Error sheet ${sheetId}:`, err);
                const errorResult = { rows: [], error: true };
                childSheetCache.set(sheetId, errorResult);
                return errorResult;
            }
        }

        async function loadDataForState(state) {
            cardsSection.style.display = 'block';
            cardsSection.innerHTML = `<div class="loading-spinner"><div class="spinner"></div><p>Loading notices for ${escapeHtml(state)}...</p></div>`;
            
            const entries = masterRows.filter(row => row.state === state);
            const sheetIds = [];
            for (let entry of entries) {
                if (entry.linkedSheetId) sheetIds.push(entry.linkedSheetId);
            }
            const uniqueSheetIds = [...new Set(sheetIds)];
            const cardItems = [];
            
            for (const sheetId of uniqueSheetIds) {
                const sheetData = await fetchChildSheet(sheetId);
                if (sheetData && sheetData.rows && sheetData.rows.length) {
                    for (let rowData of sheetData.rows) {
                        const dateRaw = rowData.col1 || '';
                        const parsedDate = parseDateFlexible(dateRaw);
                        const displayDate = parsedDate ? formatDateToDMY(parsedDate) : (dateRaw && dateRaw !== '' ? dateRaw : null);
                        
                        const titleText = isNonEmptyContent(rowData.col2) ? rowData.col2 : 'Untitled Notice';
                        const summaryText = isNonEmptyContent(rowData.col3) ? rowData.col3 : null;
                        
                        let posterUrl = null;
                        if (rowData.col4 && isValidImageUrl(rowData.col4)) {
                            posterUrl = rowData.col4.trim();
                        }
                        
                        cardItems.push({
                            id: `${sheetId}_${Date.now()}_${Math.random()}_${cardItems.length}`,
                            state: state,
                            dateObj: parsedDate,
                            dateDisplay: displayDate,
                            title: titleText,
                            summary: summaryText,
                            posterUrl: posterUrl,
                            fullRow: rowData,
                        });
                    }
                }
            }
            
            renderCards(cardItems);
        }

        function renderCards(cardsArray) {
            if (!cardsSection) return;
            
            if (cardsArray.length === 0) {
                cardsSection.innerHTML = `<div class="empty-state-card"><i class="fas fa-info-circle fa-2x"></i><p style="margin-top: 1rem;">No notices found for this hub.</p></div>`;
                return;
            }
            
            let html = `<div class="cards-grid">`;
            for (let card of cardsArray) {
                const hasPoster = card.posterUrl !== null;
                const titleHtml = card.title ? `<div class="notice-title">${escapeHtml(card.title)}</div>` : '';
                const summaryHtml = card.summary ? `<div class="notice-summary">${escapeHtml(card.summary)}</div>` : '';
                const dateHtml = card.dateDisplay ? `<div class="date-badge"><i class="far fa-calendar-alt"></i> ${escapeHtml(card.dateDisplay)}</div>` : '';
                
                html += `
                    <div class="dynamic-card" data-card-id="${escapeHtml(card.id)}">
                        <div class="card-thumbnail">
                            ${hasPoster ? 
                                `<img class="thumbnail-image" src="${escapeHtml(card.posterUrl)}" alt="thumbnail" loading="lazy" onerror="this.parentElement.innerHTML='<div class=\'no-thumbnail\'><i class=\'fas fa-image\'></i><span>No Image</span></div>'">` : 
                                `<div class="no-thumbnail"><i class="fas fa-newspaper"></i><span>No Image</span></div>`
                            }
                        </div>
                        <div class="card-content">
                            ${dateHtml}
                            ${titleHtml}
                            ${summaryHtml}
                            <div class="meta-footer">
                                <span class="state-chip"><i class="fas fa-flag"></i> ${escapeHtml(card.state)}</span>
                            </div>
                        </div>
                    </div>
                `;
            }
            html += `</div>`;
            cardsSection.innerHTML = html;
            
            document.querySelectorAll('.dynamic-card').forEach(cardDiv => {
                cardDiv.addEventListener('click', (e) => {
                    const cardId = cardDiv.getAttribute('data-card-id');
                    const selectedCard = cardsArray.find(c => c.id === cardId);
                    if (selectedCard) openModal(selectedCard);
                });
            });
        }
        
        function openModal(card) {
            const fullRow = card.fullRow || {};
            
            const fieldLabels = {
                col1: 'Date Published',
                col2: 'Title',
                col3: 'Description',
                col5: 'Additional Information',
                col6: 'Reference / Link',
                col7: 'Important Notes',
                col8: 'Category',
                col9: 'Source',
                col10: 'Remarks'
            };
            
            const nonEmptyFields = [];
            for (let i = 1; i <= 10; i++) {
                const key = `col${i}`;
                let value = fullRow[key];
                if (isNonEmptyContent(value) && i !== 4) {
                    const label = fieldLabels[key] || `Field ${i}`;
                    nonEmptyFields.push({ label, value });
                }
            }
            
            const hasImage = card.posterUrl !== null;
            
            const modal = document.createElement('div');
            modal.className = 'modal-overlay';
            
            let fieldsHtml = '';
            for (let f of nonEmptyFields) {
                let displayValue = f.value;
                if (f.value.startsWith('http')) {
                    displayValue = `<a href="${escapeHtml(f.value)}" target="_blank">${escapeHtml(f.value)}</a>`;
                }
                fieldsHtml += `
                    <div class="detail-row">
                        <div class="detail-label">${escapeHtml(f.label)}</div>
                        <div class="detail-value">${displayValue}</div>
                    </div>
                `;
            }
            
            modal.innerHTML = `
                <div class="modal-container">
                    <div class="modal-header">
                        <h3><i class="fas fa-info-circle"></i> Notice Details</h3>
                        <button class="modal-close"><i class="fas fa-times"></i></button>
                    </div>
                    <div class="modal-body">
                        ${hasImage ? `
                            <div class="modal-image-section">
                                <img class="modal-image" src="${escapeHtml(card.posterUrl)}" alt="notice image" onerror="this.parentElement.innerHTML='<div class=\'modal-image-section\' style=\'justify-content:center;\'><i class=\'fas fa-image fa-3x\' style=\'opacity:0.3;\'></i></div>'">
                            </div>
                        ` : ''}
                        <div class="modal-content-section">
                            ${fieldsHtml || '<p style="color: #64748b; text-align: center;">No additional details available.</p>'}
                            <div class="detail-row" style="margin-top: 1rem; padding-top: 1rem;">
                                <div class="detail-label">Hub</div>
                                <div class="detail-value"><span class="hub-badge"><i class="fas fa-map-marker-alt"></i> ${escapeHtml(card.state)}</span></div>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            
            document.body.appendChild(modal);
            modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
            modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
        }
        
        function escapeHtml(str) {
            if (!str) return '';
            return String(str).replace(/[&<>]/g, function(m) {
                if (m === '&') return '&amp;';
                if (m === '<') return '&lt;';
                if (m === '>') return '&gt;';
                return m;
            });
        }
        
        function closeDropdown() { 
            const dd = document.getElementById('dropdownOptions');
            if (dd) dd.classList.remove('show');
        }
        
        function toggleDropdown() { 
            const dd = document.getElementById('dropdownOptions');
            if (dd) dd.classList.toggle('show');
        }
        
        selectTrigger?.addEventListener('click', (e) => { 
            e.stopPropagation(); 
            toggleDropdown(); 
        });
        
        document.addEventListener('click', function(e) {
            const container = document.getElementById('customSelect');
            if (container && !container.contains(e.target)) closeDropdown();
        });
        
        // Initialize
        cardsSection.style.display = 'none';
        fetchMasterSheet();
    
