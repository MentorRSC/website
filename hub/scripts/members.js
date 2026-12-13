    const CARD_W = 416;
    const CARD_H = 636;
    const BG_URL = "https://lh3.googleusercontent.com/d/1e2f4G676r-kVVb9uba2O4SVHJIZvXGq9";
    const SHEET_URL = "https://docs.google.com/spreadsheets/d/1CLmhUxbgZrdlFAs_lLxYv1e6Gqikyo7MEUDSjUxnReM/gviz/tq?tqx=out:json";

    let masterMembers = [];
    let currentFilter = "active";
    let currentSort = "sheet";
    let currentSearch = "";
    let activeCardBlob = null;
    let currentMemberData = null;
    let currentQrCanvas = null;
    let withoutPhotoMode = false; // false = normal mode (with photo, QR on side), true = without photo & QR centered

    function escapeHtml(str) { if (!str) return ""; return str.replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m])); }

    function parseDateFromStr(dateStr) {
        if (!dateStr) return null;
        const monthMap = { Jan:0, Feb:1, Mar:2, Apr:3, May:4, Jun:5, Jul:6, Aug:7, Sep:8, Oct:9, Nov:10, Dec:11 };
        const match = dateStr.match(/([A-Za-z]{3})\s+(\d{4})/);
        if (match && monthMap[match[1]] !== undefined) return new Date(parseInt(match[2]), monthMap[match[1]] + 1, 0);
        const d = new Date(dateStr);
        return isNaN(d) ? null : d;
    }

    function getValidityStatus(raw) {
        if (!raw || raw === "") return { class: "valid-active", text: "Active Member", status: "active" };
        const expiry = parseDateFromStr(raw);
        if (!expiry) return { class: "valid-active", text: raw, status: "active" };
        const today = new Date(); today.setHours(0, 0, 0, 0);
        const diffDays = Math.ceil((expiry - today) / (1000 * 3600 * 24));
        if (diffDays < 0) return { class: "valid-expired", text: `Expired (${raw})`, status: "expired" };
        if (diffDays <= 30) return { class: "valid-expiring", text: `Expires in ${diffDays} days (${raw})`, status: "expiring" };
        return { class: "valid-active", text: `Valid till ${raw}`, status: "active" };
    }

    function generateQRCanvas(text, size) {
        return new Promise((resolve) => {
            const tempDiv = document.createElement("div");
            tempDiv.style.cssText = "position:absolute;left:-9999px;top:-9999px;";
            document.body.appendChild(tempDiv);
            try {
                new QRCode(tempDiv, { text: text, width: size, height: size, colorDark: "#000000", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.M });
                setTimeout(() => {
                    const finalCanvas = document.createElement("canvas");
                    finalCanvas.width = size; finalCanvas.height = size;
                    const ctx = finalCanvas.getContext("2d");
                    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, size, size);
                    const qrImg = tempDiv.querySelector("img");
                    const qrCanvas = tempDiv.querySelector("canvas");
                    if (qrImg && qrImg.complete && qrImg.naturalWidth > 0) ctx.drawImage(qrImg, 0, 0, size, size);
                    else if (qrCanvas) ctx.drawImage(qrCanvas, 0, 0, size, size);
                    document.body.removeChild(tempDiv);
                    resolve(finalCanvas);
                }, 200);
            } catch(e) { if (document.body.contains(tempDiv)) document.body.removeChild(tempDiv); resolve(null); }
        });
    }

    function loadImage(src) {
        return new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = "Anonymous";
            img.onload = () => resolve(img);
            img.onerror = () => {
                if(src && src.includes("ui-avatars")) resolve(null);
                else loadImage(`https://ui-avatars.com/api/?name=${encodeURIComponent('Member')}&size=200&background=1a73e8&color=fff`).then(resolve);
            };
            img.src = src;
        });
    }

    // Card builder: withoutPhotoMode = true -> hide photo, QR centered
    // withoutPhotoMode = false -> normal layout (photo + QR side by side)
    async function buildCard(member, qrCanvas, hidePhotoAndCenterQR) {
        const bgImg = await loadImage(BG_URL);
        const avatarUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(member.name)}&size=200&background=1a73e8&color=fff`;
        let photoImg = null;
        
        if (!hidePhotoAndCenterQR) {
            // Normal mode: try to load photo from URL, fallback to avatar
            if (member.photo) photoImg = await loadImage(member.photo);
            if (!photoImg) photoImg = await loadImage(avatarUrl);
        }
        
        const canvas = document.createElement('canvas'); 
        canvas.width = CARD_W; 
        canvas.height = CARD_H;
        const ctx = canvas.getContext('2d');
        
        // Draw background
        if (bgImg) ctx.drawImage(bgImg, 0, 0, CARD_W, CARD_H);
        else { 
            const grad = ctx.createLinearGradient(0, 0, CARD_W, CARD_H); 
            grad.addColorStop(0, '#1a73e8'); 
            grad.addColorStop(1, '#34a853'); 
            ctx.fillStyle = grad; 
            ctx.fillRect(0, 0, CARD_W, CARD_H); 
        }
        
        const centerX = CARD_W/2;
        const textBaseY = CARD_H * 0.75;
        const qrSize = 140;
        
        if (hidePhotoAndCenterQR) {
            // WITHOUT PHOTO MODE: QR centered in the middle, no photo
            const qrX = centerX - qrSize/2;
            const qrY = CARD_H/2 - qrSize/2 - 15;
            ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);
        } else {
            // NORMAL MODE: photo and QR side by side
            const photoSize = 140;
            const gap = 30;
            const totalWidth = photoSize + gap + qrSize;
            const startX = centerX - totalWidth/2;
            const photoX = startX;
            const qrX = startX + photoSize + gap;
            const elementY = CARD_H/2;
            
            if (photoImg) {
                ctx.save();
                ctx.beginPath();
                ctx.arc(photoX + photoSize/2, elementY, photoSize/2, 0, Math.PI * 2);
                ctx.closePath();
                ctx.clip();
                ctx.drawImage(photoImg, photoX, elementY - photoSize/2, photoSize, photoSize);
                ctx.restore();
                // Photo border
                ctx.beginPath();
                ctx.arc(photoX + photoSize/2, elementY, photoSize/2, 0, Math.PI * 2);
                ctx.strokeStyle = "#1a73e8";
                ctx.lineWidth = 3;
                ctx.stroke();
            }
            ctx.drawImage(qrCanvas, qrX, elementY - qrSize/2, qrSize, qrSize);
        }
        
        // Draw text (name, reg, validity)
        ctx.textAlign = "center";
        ctx.font = "bold 26px 'Segoe UI', sans-serif";
        ctx.fillStyle = "#0f172a";
        ctx.fillText(member.name, centerX, textBaseY);
        
        ctx.font = "16px monospace";
        ctx.fillStyle = "#1e3a5f";
        ctx.fillText(`ID: ${member.reg}`, centerX, textBaseY + 38);
        
        ctx.font = "15px sans-serif";
        ctx.fillStyle = member.validityText.includes("Expired") ? "#dc2626" : "#16a34a";
        ctx.fillText(member.validityText, centerX, textBaseY + 70);
        
        ctx.font = "11px sans-serif";
        ctx.fillStyle = "#64748b";
        ctx.fillText("Scan to verify membership", centerX, textBaseY + 110);
        
        return new Promise(resolve => canvas.toBlob(resolve));
    }

    async function refreshCardPreview() {
        if (!currentMemberData || !currentQrCanvas) return;
        document.getElementById("debugMsg").innerHTML = `🎨 Rendering card (Without Photo Mode: ${withoutPhotoMode})`;
        const blob = await buildCard(currentMemberData, currentQrCanvas, withoutPhotoMode);
        activeCardBlob = blob;
        const url = URL.createObjectURL(blob);
        document.getElementById("cardPreviewImage").src = url;
        if(window._currentPreviewUrl) URL.revokeObjectURL(window._currentPreviewUrl);
        window._currentPreviewUrl = url;
        
        // Update button text and style based on mode
        const toggleBtn = document.getElementById("withoutPhotoToggleBtn");
        if (withoutPhotoMode) {
            toggleBtn.innerHTML = '<i class="fas fa-user"></i> With Photo (Side Layout)';
            toggleBtn.classList.add("active");
        } else {
            toggleBtn.innerHTML = '<i class="fas fa-user-slash"></i> Without Photo (QR Centered)';
            toggleBtn.classList.remove("active");
        }
    }

    async function showIDCard(member, isExpired) {
        if (isExpired) { alert("⚠️ Membership expired. ID card cannot be generated."); return; }
        document.getElementById("debugMsg").innerHTML = `⏳ Generating QR for ${member.name}...`;
        const verifyLink = `https://mentorrsc.github.io/website/qrscan.html?id=${encodeURIComponent(member.reg)}`;
        const qrCanvas = await generateQRCanvas(verifyLink, 280);
        if (!qrCanvas) { alert("QR generation error"); return; }
        currentQrCanvas = qrCanvas;
        currentMemberData = { name: member.name, reg: member.reg, validityText: member.validityText, photo: member.photo };
        
        // Reset to normal mode (with photo) when opening a new card
        withoutPhotoMode = false;
        await refreshCardPreview();
        document.getElementById("qrPopup").style.display = "flex";
    }

    function downloadCard() { 
        if (activeCardBlob) { 
            const link = document.createElement('a'); 
            link.href = URL.createObjectURL(activeCardBlob); 
            link.download = `id_${currentMemberData?.reg || 'card'}.png`; 
            link.click(); 
            URL.revokeObjectURL(link.href);
        } 
    }
    
    window.closePopup = () => { 
        document.getElementById("qrPopup").style.display = "none"; 
        if (window._currentPreviewUrl) URL.revokeObjectURL(window._currentPreviewUrl); 
        activeCardBlob = null; 
    };
    
    window.showIDCardGlobal = (memberObj, expiredFlag) => showIDCard(memberObj, expiredFlag);

    // Single toggle function: switches between normal mode and "without photo + QR centered"
    async function toggleWithoutPhotoMode() {
        withoutPhotoMode = !withoutPhotoMode;
        await refreshCardPreview();
    }

    async function loadData() {
        try {
            const resp = await fetch(SHEET_URL, { cache: "no-store" });

            if (!resp.ok) {
                throw new Error(`Spreadsheet request failed (${resp.status})`);
            }

            const txt = await resp.text();

            // Google Visualization may wrap JSON in a callback.
            // Extract the JSON object instead of relying on a fixed character count.
            const jsonStart = txt.indexOf("{");
            const jsonEnd = txt.lastIndexOf("}");

            if (jsonStart === -1 || jsonEnd === -1 || jsonEnd <= jsonStart) {
                throw new Error("Google Sheets returned an invalid response.");
            }

            const json = JSON.parse(txt.substring(jsonStart, jsonEnd + 1));

            if (!json.table || !Array.isArray(json.table.rows)) {
                throw new Error("No spreadsheet rows were found.");
            }

            const table = json.table;
            const rows = table.rows;

            // Normalize headings so labels such as "Full Name", "full_name",
            // and "Full-Name" can be matched consistently.
            const normalizeHeader = value =>
                String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");

            const headers = (table.cols || []).map(col =>
                normalizeHeader(col.label || col.id || "")
            );

            function findColumn(possibleNames, fallbackIndex) {
                const wanted = possibleNames.map(normalizeHeader);
                const found = headers.findIndex(header => wanted.includes(header));
                return found >= 0 ? found : fallbackIndex;
            }

            // Keep the original column positions as fallbacks for this sheet.
            const NAME_COL = findColumn(
                ["Name", "Full Name", "Member Name"], 3
            );
            const VALIDITY_COL = findColumn(
                ["Validity", "Valid Till", "Expiry Date", "Expiry"], 7
            );
            const REG_COL = findColumn(
                ["Registration No", "Reg No", "Registration Number", "Member ID"], 8
            );
            const PHOTO_COL = findColumn(
                ["Photo", "Photo URL", "Image", "Image URL"], 9
            );

            // Google Sheets cells can contain both a raw value (v) and a
            // formatted/display value (f). Prefer f so HYPERLINK cells show
            // their displayed label rather than the underlying URL.
            function getCellValue(row, columnIndex) {
                const cell = row?.c?.[columnIndex];
                if (!cell) return "";

                const value = cell.f !== undefined && cell.f !== null && cell.f !== ""
                    ? cell.f
                    : cell.v;

                if (value === undefined || value === null) return "";
                return String(value).trim();
            }

            console.log("Spreadsheet headings:", headers);
            console.log("Member directory column mapping:", {
                name: NAME_COL,
                validity: VALIDITY_COL,
                registration: REG_COL,
                photo: PHOTO_COL
            });

            const membersRaw = [];

            for (let i = 0; i < rows.length; i++) {
                const row = rows[i];
                if (!row?.c) continue;

                const name = getCellValue(row, NAME_COL);
                const validityRaw = getCellValue(row, VALIDITY_COL);
                const reg = getCellValue(row, REG_COL) ||
                    `IH${String(i + 1).padStart(4, "0")}`;
                const photo = getCellValue(row, PHOTO_COL);

                if (!name || normalizeHeader(name) === "name") continue;

                // Do not accidentally treat a spreadsheet/document URL as a
                // member name. Log it so the source row can be checked.
                if (/^https?:\/\/(?:docs\.google\.com|drive\.google\.com)\//i.test(name)) {
                    console.warn(`Skipping spreadsheet/document link in source row ${i + 1}:`, name);
                    continue;
                }

                const status = getValidityStatus(validityRaw);

                membersRaw.push({
                    name,
                    reg,
                    photo,
                    validityText: status.text,
                    statusClass: status.class,
                    status: status.status
                });
            }

            // Keep the exact order returned by Google Sheets by default.
            masterMembers = membersRaw.map((member, index) => ({
                ...member,
                sl: index + 1,
                sheetOrder: index
            }));

            document.getElementById("totalMembers").innerText = masterMembers.length;
            document.getElementById("activeMembers").innerText =
                masterMembers.filter(member => member.status === "active").length;
            document.getElementById("expiringSoon").innerText =
                masterMembers.filter(member => member.status === "expiring").length;

            renderMembers();

            document.getElementById("debugMsg").innerHTML =
                `✅ ${masterMembers.length} members loaded`;

            console.log("Loaded member directory:", masterMembers);

        } catch (error) {
            console.error("Spreadsheet loading error:", error);

            document.getElementById("membersList").innerHTML =
                `<div class="no-results">⚠️ Failed to load data: ${escapeHtml(error.message)}</div>`;

            document.getElementById("debugMsg").innerHTML =
                `❌ Error: ${escapeHtml(error.message)}`;
        }
    }

    function renderMembers() {
        let filtered = [...masterMembers];
        if (currentFilter !== "all") filtered = filtered.filter(m => m.status === currentFilter);
        if (currentSearch.trim()) { const s = currentSearch.toLowerCase(); filtered = filtered.filter(m => m.name.toLowerCase().includes(s) || m.reg.toLowerCase().includes(s)); }

        // Sorting is optional. The default always follows spreadsheet row order.
        if (currentSort === "az") filtered.sort((a, b) => a.name.localeCompare(b.name));
        else if (currentSort === "za") filtered.sort((a, b) => b.name.localeCompare(a.name));
        else if (currentSort === "reg") filtered.sort((a, b) => a.reg.localeCompare(b.reg, undefined, { numeric: true }));
        else filtered.sort((a, b) => a.sheetOrder - b.sheetOrder);

        document.getElementById("searchStats").innerHTML = `${filtered.length} of ${masterMembers.length}`;
        const container = document.getElementById("membersList");
        if (filtered.length === 0) { container.innerHTML = `<div class="no-results"><i class="fas fa-user-slash"></i> No members match</div>`; return; }
        container.innerHTML = filtered.map((m, idx) => {
            const expiredFlag = m.status === "expired";
            const memberData = { name: m.name, reg: m.reg, validityText: m.validityText, status: m.status, photo: m.photo };
            const safeMember = JSON.stringify(memberData).replace(/"/g, '&quot;');
            return `<div class="member-row"><span style="color:#5f6c80;">${idx+1}</span><span class="member-name">${escapeHtml(m.name)}</span><span class="member-reg">${escapeHtml(m.reg)}</span><span class="${m.statusClass}">${escapeHtml(m.validityText)}</span><span><button class="id-btn" ${expiredFlag ? 'disabled' : ''} onclick="showIDCardGlobal(${safeMember}, ${expiredFlag})"><i class="fas fa-id-card"></i> Get ID</button></span></div>`;
        }).join('');
    }

    // Event Listeners
    document.getElementById("searchInput").addEventListener("input", (e) => { currentSearch = e.target.value; document.getElementById("clearSearchBtn").style.display = currentSearch ? "block" : "none"; if(currentSearch.trim()){ currentFilter="all"; document.querySelectorAll(".filter-chip").forEach(b=>b.classList.remove("active")); document.querySelector('[data-filter="all"]').classList.add("active"); } renderMembers(); });
    document.getElementById("clearSearchBtn").addEventListener("click", () => { document.getElementById("searchInput").value = ""; currentSearch = ""; document.getElementById("clearSearchBtn").style.display = "none"; renderMembers(); });
    document.querySelectorAll(".filter-chip").forEach(btn => { btn.addEventListener("click", () => { document.querySelectorAll(".filter-chip").forEach(b=>b.classList.remove("active")); btn.classList.add("active"); currentFilter = btn.dataset.filter; renderMembers(); }); });
    document.getElementById("sortSelect")?.addEventListener("change", (e) => {
        currentSort = e.target.value;
        renderMembers();
    });
    document.getElementById("downloadCardBtn")?.addEventListener("click", downloadCard);
    document.getElementById("mobileMenuBtn")?.addEventListener("click", () => document.getElementById("navMenu").querySelector("ul")?.classList.toggle("show"));
    document.getElementById("debugToggle")?.addEventListener("click", () => { const panel = document.getElementById("debugPanel"); panel.style.display = panel.style.display === "none" ? "block" : "none"; });
    document.getElementById("debugPanel").style.display = "none";
    
    // Single toggle button event
    document.getElementById("withoutPhotoToggleBtn").addEventListener("click", toggleWithoutPhotoMode);
    
    loadData();
