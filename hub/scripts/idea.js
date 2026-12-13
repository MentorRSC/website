        // Example tab switching
        function switchExampleTab(tabName) {
            // Hide all example contents
            document.querySelectorAll('.example-content').forEach(content => {
                content.classList.remove('active');
            });
            
            // Remove active class from all tabs
            document.querySelectorAll('.example-tab').forEach(tab => {
                tab.classList.remove('active');
            });
            
            // Show selected example content
            document.getElementById(tabName + '-example').classList.add('active');
            
            // Add active class to clicked tab
            event.target.classList.add('active');
        }

// Form submission: paste your Apps Script web app URL below (see apps-script/ideas.gs)
const IDEA_SCRIPT_URL = "";
const DRAFT_KEY = "ideaDraft";
const ideaForm = document.getElementById('ideaSubmissionForm');
const ideaFields = () => [...ideaForm.querySelectorAll('input, select, textarea')]
    .filter(el => (el.id || el.name) && !['file', 'submit', 'button'].includes(el.type));
const fieldValue = el => ['checkbox', 'radio'].includes(el.type) ? (el.checked ? el.value : '') : el.value.trim();

try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}');
    ideaFields().forEach(el => {
        const v = draft[el.id || el.name];
        if (v === undefined) return;
        if (['checkbox', 'radio'].includes(el.type)) el.checked = v !== '';
        else el.value = v;
    });
} catch (e) { console.warn('Draft not restored', e); }

ideaForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (!this.reportValidity()) return;
    if (!IDEA_SCRIPT_URL) {
        alert('Online submission is not set up yet. Your idea has not been sent.');
        return;
    }
    const button = this.querySelector('[type="submit"]');
    if (button) button.disabled = true;
    const data = new URLSearchParams();
    ideaFields().forEach(el => { const v = fieldValue(el); if (v) data.append(el.id || el.name, v); });
    try {
        const res = await fetch(IDEA_SCRIPT_URL, { method: 'POST', body: data });
        const result = await res.json();
        if (!result.ok) throw new Error(result.error);
        alert('Thank you! Your idea has been submitted.');
        this.reset();
        try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
    } catch (err) {
        console.error(err);
        alert('We could not confirm your submission. Please save a draft and try again later.');
    } finally {
        if (button) button.disabled = false;
    }
});

function saveAsDraft() {
    try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(Object.fromEntries(
            ideaFields().map(el => [el.id || el.name, fieldValue(el)]))));
        alert('Draft saved on this device.');
    } catch (e) {
        alert('This browser could not save the draft.');
    }
}

        // Smooth scrolling for anchor links
        document.querySelectorAll('a[href^="#"]').forEach(anchor => {
            anchor.addEventListener('click', function (e) {
                e.preventDefault();
                
                const targetId = this.getAttribute('href');
                if(targetId === '#') return;
                
                const targetElement = document.querySelector(targetId);
                if(targetElement) {
                    window.scrollTo({
                        top: targetElement.offsetTop - 100,
                        behavior: 'smooth'
                    });
                }
            });
        });
    
