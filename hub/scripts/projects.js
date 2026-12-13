    (function() {
        const SHEET_ID = '1kAdm80nruqyRdq_vl94_TvAGdq5nslAfrymIL1zwxhM';
        const SHEET_NAME = 'Sheet1';
        const SHEET_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${SHEET_NAME}`;

        let projects = [];
        let searchTerm = '';
        let currentStatus = 'all';
        let currentCategory = 'all';
        let currentSort = 'default';
        let activePopup = null;

        function parseMembers(str) { if (!str) return []; try { let arr = JSON.parse(str); return Array.isArray(arr) ? arr : [str]; } catch(e) { return str.split(/[,;]/).map(s=>s.trim()).filter(s=>s); } }
        function parseTags(str) { if (!str) return []; try { let arr = JSON.parse(str); return Array.isArray(arr) ? arr : [str]; } catch(e) { return str.split(/[,;]/).map(s=>s.trim()).filter(s=>s); } }
        function parseAchievements(str) { if (!str) return []; try { let arr = JSON.parse(str); return Array.isArray(arr) ? arr : [str]; } catch(e) { return str.split(/[,;]/).map(s=>s.trim()); } }
        function escapeHtml(s) { if(!s) return ''; return String(s).replace(/[&<>]/g, function(m){ if(m==='&') return '&amp;'; if(m==='<') return '&lt;'; if(m==='>') return '&gt;'; return m;}); }
        
        function formatDate(d) { 
            if(!d || d === '' || d === 'TBD') return ''; 
            try{ 
                let dateStr = String(d);
                if(dateStr.includes('/')) {
                    let parts = dateStr.split('/');
                    if(parts.length === 3) {
                        let formatted = `${parts[2]}-${parts[1].padStart(2,'0')}-${parts[0].padStart(2,'0')}`;
                        let date = new Date(formatted);
                        if(!isNaN(date.getTime())) return date.toLocaleDateString('en-IN');
                    }
                }
                let date = new Date(dateStr);
                if(!isNaN(date.getTime())) return date.toLocaleDateString('en-IN');
                return dateStr;
            } catch(e){ return d; } 
        }
        
        function getStatusClass(st) { if(st==='completed') return 'status-completed'; if(st==='ongoing') return 'status-ongoing'; return 'status-planning'; }
        function getStatusText(st) { if(st==='completed') return 'Completed'; if(st==='ongoing') return 'In Progress'; return 'Planning'; }
        function hasValue(val) { return val && val !== '' && val !== '#' && val !== 'TBD' && val !== '0'; }

        function openPopup(url, title) {
            if(activePopup) {
                activePopup.remove();
                activePopup = null;
            }
            const popup = document.createElement('div');
            popup.className = 'popup-window';
            popup.innerHTML = `
                <div class="popup-header">
                    <h3><i class="fas fa-external-link-alt"></i> ${escapeHtml(title)}</h3>
                    <button class="close-popup"><i class="fas fa-times"></i></button>
                </div>
                <iframe class="popup-iframe" src="${escapeHtml(url)}" sandbox="allow-same-origin allow-scripts allow-popups allow-forms allow-modals"></iframe>
            `;
            document.body.appendChild(popup);
            activePopup = popup;
            popup.querySelector('.close-popup').addEventListener('click', () => {
                popup.remove();
                activePopup = null;
            });
        }

        function openInNewTab(url) {
            window.open(url, '_blank', 'noopener,noreferrer');
        }

        async function fetchProjects() {
            const grid = document.getElementById('projects-grid');
            grid.innerHTML = `<div class="loading"><i class="fas fa-spinner fa-spin"></i><p>Fetching live data from Innovation Hub sheet...</p></div>`;
            try {
                const resp = await fetch(SHEET_URL);
                if(!resp.ok) throw new Error(`HTTP ${resp.status}`);
                const text = await resp.text();
                const json = JSON.parse(text.substring(47, text.length-2));
                const rows = json.table.rows;
                if(!rows || rows.length < 2) { projects = []; }
                else {
                    const rawProjects = rows.slice(1).map((row, idx) => {
                        const c = row.c || [];
                        let progressValue = c[8]?.v;
                        let progressNum = 0;
                        if(progressValue) {
                            if(typeof progressValue === 'string' && progressValue.includes('%')) {
                                progressNum = parseInt(progressValue, 10);
                            } else {
                                progressNum = parseInt(progressValue, 10);
                            }
                        }
                        return {
                            id: c[0]?.v ?? idx+1,
                            name: c[1]?.v ?? 'Unnamed Project',
                            category: c[2]?.v ?? 'General',
                            description: c[3]?.v ?? '',
                            startDate: c[4]?.v ?? '',
                            endDate: c[5]?.v ?? '',
                            members: parseMembers(c[6]?.v),
                            status: (c[7]?.v ?? 'planning').toLowerCase(),
                            progress: isNaN(progressNum) ? 0 : progressNum,
                            budget: c[9]?.v ? parseFloat(String(c[9].v).replace(/[^0-9.-]/g, '')) : 0,
                            priority: c[10]?.v ?? 'medium',
                            resources: c[11]?.v ?? '',
                            milestones: c[12]?.v ?? '',
                            results: c[13]?.v ?? '',
                            achievements: parseAchievements(c[14]?.v),
                            completionDate: c[15]?.v ?? '',
                            rating: c[16]?.v ? parseFloat(c[16].v) : 0,
                            tags: parseTags(c[17]?.v),
                            detailsLink: c[18]?.v ?? '#',
                            githubLink: c[19]?.v ?? '#',
                            teamName: c[20]?.v ?? '',
                            imageLink: c[21]?.v ?? ''
                        };
                    });
                    projects = rawProjects.filter(p => p.name && p.name.trim().length > 0);
                }
                updateStats();
                renderProjects();
            } catch(err) {
                console.error("Sheet fetch error:", err);
                projects = [];
                updateStats();
                renderProjects();
                document.getElementById('projects-grid').innerHTML = `<div class="no-projects"><i class="fas fa-exclamation-triangle"></i><p>⚠️ Could not load spreadsheet. Make sure sheet is public.<br>Using demo mode? Check console.</p></div>`;
            }
        }

        function updateStats() {
            document.getElementById('total-projects').innerText = projects.length;
            document.getElementById('completed-projects').innerText = projects.filter(p=>p.status==='completed').length;
            document.getElementById('ongoing-projects').innerText = projects.filter(p=>p.status==='ongoing').length;
        }

        function getFilteredSorted() {
            let filtered = projects.filter(p => {
                const matchSearch = searchTerm === '' || 
                    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    (p.description && p.description.toLowerCase().includes(searchTerm.toLowerCase())) ||
                    (p.teamName && p.teamName.toLowerCase().includes(searchTerm.toLowerCase()));
                const matchStatus = currentStatus === 'all' || p.status === currentStatus;
                const matchCat = currentCategory === 'all' || p.category === currentCategory;
                return matchSearch && matchStatus && matchCat;
            });
            if(currentSort === 'progress-high') filtered.sort((a,b)=> (b.progress||0) - (a.progress||0));
            else if(currentSort === 'rating-high') filtered.sort((a,b)=> (b.rating||0) - (a.rating||0));
            else if(currentSort === 'newest') filtered.sort((a,b)=> (b.id||0) - (a.id||0));
            else filtered.sort((a,b)=> (a.id||0) - (b.id||0));
            return filtered;
        }

        function openDetailModal(project) {
            const modal = document.getElementById('detailModal');
            const titleEl = document.getElementById('detailModalTitle');
            const bodyEl = document.getElementById('detailModalBody');
            titleEl.innerHTML = `<i class="fas fa-project-diagram"></i> ${escapeHtml(project.name)}`;
            
            let sections = [];
            
            let actionButtonsHtml = '';
            if(hasValue(project.detailsLink) || hasValue(project.githubLink)) {
                actionButtonsHtml = `<div class="modal-action-buttons">`;
                if(hasValue(project.detailsLink)) {
                    actionButtonsHtml += `<button onclick="window.openPopup('${project.detailsLink}', 'Live Site')" class="modal-action-btn site-btn"><i class="fas fa-globe"></i> Live Site (Popup)</button>`;
                    actionButtonsHtml += `<button onclick="window.openInNewTab('${project.detailsLink}')" class="modal-action-btn newtab-btn"><i class="fas fa-external-link-alt"></i> Live Site (New Tab)</button>`;
                }
                if(hasValue(project.githubLink)) {
                    actionButtonsHtml += `<button onclick="window.openPopup('${project.githubLink}', 'GitHub Repository')" class="modal-action-btn github-btn"><i class="fab fa-github"></i> GitHub (Popup)</button>`;
                    actionButtonsHtml += `<button onclick="window.openInNewTab('${project.githubLink}')" class="modal-action-btn newtab-btn"><i class="fas fa-external-link-alt"></i> GitHub (New Tab)</button>`;
                }
                actionButtonsHtml += `</div>`;
                sections.push(actionButtonsHtml);
            }
            
            if(hasValue(project.imageLink)) {
                sections.push(`<div class="modal-image-container"><img src="${escapeHtml(project.imageLink)}" alt="${escapeHtml(project.name)}" class="modal-image" onerror="this.style.display='none'"></div>`);
            }
            
            if(project.description && project.description !== '') {
                sections.push(`<div class="detail-section"><div class="detail-label"><i class="fas fa-align-left"></i> DESCRIPTION</div><div class="detail-value">${escapeHtml(project.description)}</div></div>`);
            }
            
            if((project.teamName && project.teamName !== '') || (project.members && project.members.length > 0)) {
                let membersHtml = '';
                if(project.teamName) membersHtml += `<strong>${escapeHtml(project.teamName)}</strong><br>`;
                if(project.members && project.members.length > 0) {
                    membersHtml += `<div class="members-list">${project.members.map(m => `<span class="member-badge">${escapeHtml(m)}</span>`).join('')}</div>`;
                }
                sections.push(`<div class="detail-section"><div class="detail-label"><i class="fas fa-users"></i> TEAM / MEMBERS</div><div class="detail-value">${membersHtml}</div></div>`);
            }
            
            let progressHtml = `<div class="detail-value">Status: <strong>${getStatusText(project.status)}</strong> | Progress: ${project.progress || 0}%</div>`;
            let datesHtml = '';
            const startDateFormatted = formatDate(project.startDate);
            const endDateFormatted = formatDate(project.endDate);
            if(startDateFormatted) datesHtml += `Start: ${startDateFormatted} `;
            if(endDateFormatted) datesHtml += `| End: ${endDateFormatted} `;
            if(datesHtml) progressHtml += `<div class="detail-value" style="margin-top:0.5rem;">${datesHtml}</div>`;
            sections.push(`<div class="detail-section"><div class="detail-label"><i class="fas fa-chart-line"></i> PROGRESS & STATUS</div>${progressHtml}</div>`);
            
            sections.push(`<div class="detail-section"><div class="detail-label"><i class="fas fa-tag"></i> CATEGORY & PRIORITY</div><div class="detail-value">${escapeHtml(project.category)} | Priority: ${project.priority}</div></div>`);
            
            let ratingHtml = `<div class="detail-value">⭐ Rating: ${project.rating > 0 ? project.rating.toFixed(1) + '/5' : 'Not rated yet'}</div>`;
            if(project.achievements && project.achievements.length > 0) {
                ratingHtml += `<div class="detail-value" style="margin-top:0.5rem;"><strong>Achievements:</strong> <ul class="achievement-list">${project.achievements.map(a => `<li><i class="fas fa-trophy"></i> ${escapeHtml(a)}</li>`).join('')}</ul></div>`;
            }
            sections.push(`<div class="detail-section"><div class="detail-label"><i class="fas fa-star"></i> RATING & ACHIEVEMENTS</div>${ratingHtml}</div>`);
            
            if(hasValue(project.resources) || hasValue(project.milestones) || hasValue(project.results)) {
                let resourcesHtml = '';
                if(hasValue(project.resources)) resourcesHtml += `<div class="detail-value"><strong>Resources:</strong> ${escapeHtml(project.resources)}</div>`;
                if(hasValue(project.milestones)) resourcesHtml += `<div class="detail-value"><strong>Milestones:</strong> ${escapeHtml(project.milestones)}</div>`;
                if(hasValue(project.results)) resourcesHtml += `<div class="detail-value"><strong>Results:</strong> ${escapeHtml(project.results)}</div>`;
                if(resourcesHtml) sections.push(`<div class="detail-section"><div class="detail-label"><i class="fas fa-cogs"></i> RESOURCES & MILESTONES</div>${resourcesHtml}</div>`);
            }
            
            let budgetHtml = '';
            if(project.budget > 0) budgetHtml += `Budget: ₹${project.budget.toLocaleString()}`;
            const completionDateFormatted = formatDate(project.completionDate);
            if(completionDateFormatted) budgetHtml += `${budgetHtml ? ' | ' : ''}Completion Date: ${completionDateFormatted}`;
            if(budgetHtml) sections.push(`<div class="detail-section"><div class="detail-label"><i class="fas fa-chart-simple"></i> BUDGET & COMPLETION</div><div class="detail-value">${budgetHtml}</div></div>`);
            
            if(project.tags && project.tags.length > 0) {
                sections.push(`<div class="detail-section"><div class="detail-label"><i class="fas fa-hashtag"></i> TAGS</div><div class="project-tags" style="margin-top:0;">${project.tags.map(t => `<span class="tag">#${escapeHtml(t)}</span>`).join('')}</div></div>`);
            }
            
            bodyEl.innerHTML = sections.join('');
            modal.classList.add('active');
        }

        function renderProjects() {
            const filtered = getFilteredSorted();
            const grid = document.getElementById('projects-grid');
            if(filtered.length === 0) { grid.innerHTML = `<div class="no-projects"><i class="fas fa-folder-open"></i><p>✨ No projects match your filters.</p></div>`; return; }
            
            grid.innerHTML = filtered.map(proj => {
                const teamDisplay = proj.teamName || (proj.members.length>0 ? proj.members[0] : 'Student Team');
                const ratingStars = proj.rating > 0 ? proj.rating.toFixed(1) : 'N/A';
                const startDateFormatted = formatDate(proj.startDate);
                
                let imageHtml = '';
                if(hasValue(proj.imageLink)) {
                    imageHtml = `<div class="project-image"><img src="${escapeHtml(proj.imageLink)}" alt="${escapeHtml(proj.name)}" loading="lazy" onerror="this.style.display='none'"></div>`;
                }
                
                return `
                    <div class="project-card" data-project-id="${proj.id}">
                        <div class="project-header">
                            <div class="project-category"><i class="fas fa-cube"></i> ${escapeHtml(proj.category)}</div>
                            <div class="project-status ${getStatusClass(proj.status)}">${getStatusText(proj.status)}</div>
                            <h3 class="project-title">${escapeHtml(proj.name)}</h3>
                        </div>
                        <div class="project-content">
                            <p class="project-description">${escapeHtml(proj.description ? proj.description.substring(0, 120) : 'No description')}${proj.description && proj.description.length>120?'...':''}</p>
                            ${imageHtml}
                            <div class="project-meta">
                                <span><i class="fas fa-users"></i> ${escapeHtml(teamDisplay)}</span>
                                ${startDateFormatted ? `<span><i class="fas fa-calendar"></i> ${startDateFormatted}</span>` : ''}
                            </div>
                            <div class="progress-bar-container"><div class="progress-label"><span>Completion</span><span>${proj.progress || 0}%</span></div><div class="progress-bar"><div class="progress-fill" style="width: ${proj.progress || 0}%;"></div></div></div>
                            ${proj.tags && proj.tags.length ? `<div class="project-tags">${proj.tags.slice(0,3).map(t=>`<span class="tag">#${escapeHtml(t)}</span>`).join('')}</div>` : ''}
                            <div class="project-footer"><span class="details-btn"><i class="fas fa-expand-alt"></i> Quick View</span><div class="project-rating"><i class="fas fa-star"></i> ${ratingStars}</div></div>
                        </div>
                    </div>`;
            }).join('');
        }

        function setupDelegation() {
            const grid = document.getElementById('projects-grid');
            grid.addEventListener('click', (e) => {
                const card = e.target.closest('.project-card');
                if(!card) return;
                const projId = card.getAttribute('data-project-id');
                const project = projects.find(p => String(p.id) === projId);
                if(project) openDetailModal(project);
            });
        }

        window.openPopup = openPopup;
        window.openInNewTab = openInNewTab;

        document.getElementById('search-input')?.addEventListener('input', (e) => { searchTerm = e.target.value; renderProjects(); });
        document.getElementById('status-filter')?.addEventListener('change', (e) => { currentStatus = e.target.value; renderProjects(); });
        document.getElementById('category-filter')?.addEventListener('change', (e) => { currentCategory = e.target.value; renderProjects(); });
        document.getElementById('sort-select')?.addEventListener('change', (e) => { currentSort = e.target.value; renderProjects(); });
        document.getElementById('closeDetailModalBtn')?.addEventListener('click', () => document.getElementById('detailModal').classList.remove('active'));
        document.getElementById('detailModal')?.addEventListener('click', (e) => { if(e.target === document.getElementById('detailModal')) document.getElementById('detailModal').classList.remove('active'); });
        
        const periodicBtn = document.getElementById('periodicTableNavBtn');
        const periodicModal = document.getElementById('periodicModal');
        const closePeriodic = document.getElementById('closePeriodicBtn');
        if(periodicBtn) periodicBtn.addEventListener('click', (e) => { e.preventDefault(); periodicModal.classList.add('active'); });
        if(closePeriodic) closePeriodic.addEventListener('click', () => periodicModal.classList.remove('active'));
        periodicModal?.addEventListener('click', (e) => { if(e.target === periodicModal) periodicModal.classList.remove('active'); });
        
        const mobileBtn = document.getElementById('mobileMenuBtn');
        const navMenu = document.getElementById('navMenu');
        if(mobileBtn) mobileBtn.addEventListener('click', () => navMenu.classList.toggle('active'));
        
        fetchProjects();
        setupDelegation();
    })();
