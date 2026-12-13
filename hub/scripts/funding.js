        // Google Sheet Configuration
        const SHEET_ID = '14_pYwhbnTi1yMojs0Ul4NLUqVnya8OHo9cTUylNH0tk';
        const SHEET_NAME = 'Sheet1';
        const SHEET_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${SHEET_NAME}`;

        let projects = [];
        let searchTerm = '';
        let currentSort = 'default';

        // Helper: Check if a project has all essential fields and a valid title
        function isValidProject(project) {
            // Must have non-empty title (no "untitled" or empty)
            const titleValid = project.title && typeof project.title === 'string' && project.title.trim().length > 0;
            const notPlaceholder = titleValid && !project.title.toLowerCase().includes('untitled');
            // Goal must be > 0
            const goalValid = typeof project.goal === 'number' && project.goal > 0;
            // Team name must be present and not empty
            const teamValid = project.team && typeof project.team === 'string' && project.team.trim().length > 0;
            
            return notPlaceholder && goalValid && teamValid;
        }

        async function fetchProjects() {
            const grid = document.getElementById('projects-grid');
            grid.innerHTML = `<div class="loading"><i class="fas fa-spinner"></i><p>Fetching live projects from spreadsheet...</p></div>`;
            
            try {
                const response = await fetch(SHEET_URL);
                if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
                const text = await response.text();
                const json = JSON.parse(text.substring(47, text.length - 2));
                
                const rows = json.table.rows;
                if (!rows || rows.length < 2) {
                    // No data rows found - show empty state, no fallback
                    projects = [];
                } else {
                    // Parse rows (skip header row at index 0)
                    const rawProjects = rows.slice(1).map((row, index) => {
                        const cells = row.c || [];
                        // UPDATED COLUMN MAPPING:
                        // Column 0: SlNo
                        // Column 1: Title
                        // Column 2: Team
                        // Column 3: Description
                        // Column 4: Goal (Target Amount)
                        // Column 5: Supporters (Number of Backers)
                        // Column 6: Contact
                        // Column 7: Rating
                        // Column 8: COLLECTED/RAISED AMOUNT (NEW COLUMN)
                        
                        let title = cells[1] ? cells[1].v : '';
                        let team = cells[2] ? cells[2].v : '';
                        let description = cells[3] ? cells[3].v : '';
                        let goal = cells[4] ? parseFloat(cells[4].v) : 0;
                        let supporters = cells[5] ? parseInt(cells[5].v) : 0;
                        let contact = cells[6] ? cells[6].v : '';
                        let rating = cells[7] ? parseFloat(cells[7].v) : 0;
                        let raised = cells[8] ? parseFloat(cells[8].v) : 0;  // NEW: Actual collected amount from sheet
                        
                        // Clean up data types
                        if (isNaN(goal)) goal = 0;
                        if (isNaN(supporters)) supporters = 0;
                        if (isNaN(rating)) rating = 0;
                        if (isNaN(raised)) raised = 0;
                        
                        // Clean strings
                        if (typeof title === 'string') title = title.trim();
                        else title = '';
                        if (typeof team === 'string') team = team.trim();
                        else team = '';
                        if (typeof description === 'string') description = description.trim();
                        else description = '';
                        if (typeof contact === 'string') contact = contact.trim();
                        else contact = '';
                        
                        return {
                            slno: index + 1,
                            title: title,
                            team: team,
                            description: description || 'No description provided. Contact the team for more details.',
                            goal: goal,
                            supporters: supporters,
                            contact: contact,
                            rating: rating,
                            raised: raised  // NEW: Actual collected amount
                        };
                    });
                    
                    // Filter out invalid projects - ONLY keep valid ones from sheet
                    projects = rawProjects.filter(project => isValidProject(project));
                    
                    // Log for debugging (optional)
                    console.log('Loaded projects:', projects.map(p => ({title: p.title, raised: p.raised, goal: p.goal})));
                }
                
                updateStats();
                renderProjects();
                
            } catch (error) {
                console.error('Error fetching Google Sheet data:', error);
                // On error, show empty state - NO FALLBACK SAMPLE DATA
                projects = [];
                updateStats();
                renderProjects();
                const gridElem = document.getElementById('projects-grid');
                if (gridElem && projects.length === 0) {
                    gridElem.innerHTML = `<div class="no-projects"><i class="fas fa-exclamation-triangle"></i><p>Unable to load projects from spreadsheet. Please check your connection or sheet permissions.</p></div>`;
                }
            }
        }

        function getFilteredAndSortedProjects() {
            let filtered = projects.filter(project => {
                const matchesSearch = searchTerm === '' || 
                    project.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    project.team.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    (project.description && project.description.toLowerCase().includes(searchTerm.toLowerCase()));
                return matchesSearch;
            });

            // Apply sorting - Added 'raised-high' option
            switch(currentSort) {
                case 'goal-high':
                    filtered.sort((a, b) => (b.goal || 0) - (a.goal || 0));
                    break;
                case 'goal-low':
                    filtered.sort((a, b) => (a.goal || 0) - (b.goal || 0));
                    break;
                case 'supporters':
                    filtered.sort((a, b) => (b.supporters || 0) - (a.supporters || 0));
                    break;
                case 'rating':
                    filtered.sort((a, b) => (b.rating || 0) - (a.rating || 0));
                    break;
                case 'raised-high':
                    filtered.sort((a, b) => (b.raised || 0) - (a.raised || 0));
                    break;
                default:
                    filtered.sort((a, b) => (a.slno || 0) - (b.slno || 0));
            }
            return filtered;
        }

        function formatCurrency(amount) {
            return new Intl.NumberFormat('en-IN', {
                style: 'currency',
                currency: 'INR',
                maximumFractionDigits: 0
            }).format(amount || 0);
        }

        function getRandomIcon() {
            const icons = ['fa-microchip', 'fa-leaf', 'fa-hand-holding-heart', 'fa-pencil-ruler', 'fa-rocket', 'fa-brain', 'fa-robot'];
            return icons[Math.floor(Math.random() * icons.length)];
        }

        function escapeHtml(str) {
            if (!str) return '';
            return str.replace(/[&<>]/g, function(m) {
                if (m === '&') return '&amp;';
                if (m === '<') return '&lt;';
                if (m === '>') return '&gt;';
                return m;
            });
        }

        function renderProjects() {
            const filtered = getFilteredAndSortedProjects();
            const grid = document.getElementById('projects-grid');
            
            if (!grid) return;
            
            if (filtered.length === 0) {
                grid.innerHTML = `<div class="no-projects"><i class="fas fa-folder-open"></i><p>No active projects found. Check back later for new student innovations!</p></div>`;
                return;
            }
            
            // Render each project using ACTUAL raised amount from sheet
            grid.innerHTML = filtered.map(project => {
                // Use actual raised amount from sheet (Column 8)
                const raisedAmount = project.raised || 0;
                const percentRaised = project.goal > 0 ? Math.min(100, (raisedAmount / project.goal) * 100) : 0;
                const displayRating = project.rating > 0 ? project.rating.toFixed(1) : 'New';
                
                return `
                    <div class="project-card">
                        <div class="project-image">
                            <i class="fas ${getRandomIcon()}"></i>
                            <div class="project-rating">
                                <i class="fas fa-star"></i> ${displayRating}
                            </div>
                        </div>
                        <div class="project-content">
                            <h3 class="project-title">${escapeHtml(project.title)}</h3>
                            <div class="project-team">
                                <i class="fas fa-users"></i> ${escapeHtml(project.team)}
                            </div>
                            <p class="project-description">${escapeHtml(project.description)}</p>
                            <div class="funding-progress">
                                <div class="progress-bar">
                                    <div class="progress-fill" style="width: ${percentRaised}%;"></div>
                                </div>
                                <div class="funding-stats">
                                    <span class="funding-raised">${formatCurrency(raisedAmount)} raised</span>
                                    <span class="funding-goal">of ${formatCurrency(project.goal)}</span>
                                </div>
                            </div>
                            <div class="project-footer">
                                <a href="#" class="donate-btn" data-contact="${escapeHtml(project.contact || 'mentorinnovationhub@gmail.com')}" data-title="${escapeHtml(project.title)}" data-project-id="${project.slno}">
                                    <i class="fas fa-hand-holding-heart"></i> Support Project
                                </a>
                                <div class="project-supporters">
                                    <i class="fas fa-user-friends"></i> ${project.supporters || 0} supporters
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');

            // Add donate button event listeners
            document.querySelectorAll('.donate-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.preventDefault();
                    const title = btn.dataset.title;
                    const contact = btn.dataset.contact;
                    const projectId = btn.dataset.projectId;
                    
                    // Show donation dialog with amount input
                    const amount = prompt(`How much would you like to donate to "${title}"?\n\nEnter amount in INR (Minimum ₹100):`, "500");
                    
                    if (amount && !isNaN(amount) && parseInt(amount) >= 100) {
                        alert(`Thank you for your donation of ₹${amount} to "${title}"!\n\nYou will receive a confirmation email shortly.\nContact: ${contact}\n\n(Note: Payment gateway integration coming soon. For now, please contact the team directly.)`);
                        
                        // In a real implementation, you would:
                        // 1. Process payment through Razorpay/PayTM
                        // 2. After successful payment, update the sheet with new raised amount
                        // 3. Increment supporters count
                        // 4. Refresh the projects list
                    } else if (amount) {
                        alert("Minimum donation amount is ₹100. Please try again.");
                    }
                });
            });
        }

        function updateStats() {
            const totalProjects = projects.length;
            // Calculate total raised based on ACTUAL raised amounts from sheet
            const totalRaised = projects.reduce((sum, p) => sum + (p.raised || 0), 0);
            const totalSupporters = projects.reduce((sum, p) => sum + (p.supporters || 0), 0);
            
            const totalProjectsElem = document.getElementById('total-projects');
            const totalFundingElem = document.getElementById('total-funding');
            const totalBackersElem = document.getElementById('total-backers');
            
            if (totalProjectsElem) totalProjectsElem.textContent = totalProjects;
            if (totalFundingElem) totalFundingElem.textContent = formatCurrency(totalRaised);
            if (totalBackersElem) totalBackersElem.textContent = totalSupporters;
        }

        // Event listeners
        const searchInput = document.getElementById('search-input');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                searchTerm = e.target.value;
                renderProjects();
            });
        }

        const sortSelect = document.getElementById('sort-select');
        if (sortSelect) {
            sortSelect.addEventListener('change', (e) => {
                currentSort = e.target.value;
                renderProjects();
            });
        }

        const mobileMenu = document.querySelector('.mobile-menu');
        if (mobileMenu) {
            mobileMenu.addEventListener('click', () => {
                const navMenu = document.querySelector('.nav-menu');
                if (navMenu) navMenu.classList.toggle('active');
            });
        }

        // Initialize
        fetchProjects();
    
