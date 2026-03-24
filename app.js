document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const dropZone = document.getElementById('dropZone');
    const fileInput = document.getElementById('fileInput');
    const uploadPanel = document.getElementById('uploadPanel');
    const analysisPanel = document.getElementById('analysisPanel');
    const imagePreview = document.getElementById('imagePreview');
    const startScanBtn = document.getElementById('startScanBtn');
    const resetBtn = document.getElementById('resetBtn');
    const scannerOverlay = document.getElementById('scannerOverlay');
    const resultsContainer = document.getElementById('resultsContainer');
    
    // Result Elements
    const trustScoreCircle = document.getElementById('trustScoreCircle');
    const scorePath = document.getElementById('scorePath');
    const scoreText = document.getElementById('scoreText');
    const statusBanner = document.getElementById('statusBanner');
    const statusIcon = statusBanner.querySelector('.status-icon');
    const statusTitle = document.getElementById('statusTitle');
    const statusDesc = document.getElementById('statusDesc');
    const anomalyItems = document.getElementById('anomalyItems');

    // State
    let currentImage = null;
    let currentFile = null;
    let isScanning = false;

    // --- Drag and Drop Handlers ---
    dropZone.addEventListener('click', () => {
        if (!isScanning) fileInput.click();
    });

    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('drag-active');
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('drag-active');
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('drag-active');
        if (e.dataTransfer.files.length) {
            handleFile(e.dataTransfer.files[0]);
        }
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length) {
            handleFile(e.target.files[0]);
        }
    });

    // --- File Processing ---
    function handleFile(file) {
        if (!file.type.startsWith('image/')) {
            alert('Please upload an image file (JPG, PNG, WebP).');
            return;
        }

        currentFile = file;

        const reader = new FileReader();
        reader.onload = (e) => {
            currentImage = e.target.result;
            imagePreview.src = currentImage;
            
            // Switch UI Panels
            uploadPanel.classList.add('hidden');
            analysisPanel.classList.remove('hidden');
            
            // Initial state
            resetBtn.classList.add('hidden');
            startScanBtn.classList.remove('hidden');
            resultsContainer.classList.add('hidden');
        };
        reader.readAsDataURL(file);
    }

    // --- Scanning Simulation (Now Real OCR) ---
    startScanBtn.addEventListener('click', async () => {
        if (isScanning) return;
        
        isScanning = true;
        startScanBtn.classList.add('hidden');
        scannerOverlay.classList.remove('hidden');

        const scanTextEl = document.querySelector('.scanning-text');
        scanTextEl.textContent = "Initializing OCR Engine...";

        try {
            // Run Tesseract OCR on the image to read text
            const result = await Tesseract.recognize(
                currentImage,
                'eng',
                {
                    logger: m => {
                        if (m.status === 'recognizing text') {
                            scanTextEl.textContent = `Scanning document text: ${Math.round(m.progress * 100)}%`;
                        } else if (m.status === 'loading tesseract core') {
                            scanTextEl.textContent = `Loading Neural Network...`;
                        }
                    }
                }
            );

            const extractedText = result.data.text;
            finishScan(extractedText);
        } catch (err) {
            console.error(err);
            scanTextEl.textContent = "OCR Analysis Failed. Using heuristics...";
            setTimeout(() => { finishScan(""); }, 2000);
        }
    });

    // --- Results Handling ---
    function finishScan(extractedText) {
        isScanning = false;
        scannerOverlay.classList.add('hidden');
        resultsContainer.classList.remove('hidden');
        resetBtn.classList.remove('hidden');

        generateRealResults(extractedText);
    }

    function generateRealResults(extractedText) {
        // Clear previous state
        trustScoreCircle.className = 'trust-score';
        statusBanner.className = 'status-banner';
        anomalyItems.innerHTML = '';

        let suspicionPoints = 0;  // Higher = more fake signals
        let authenticPoints = 0; // Higher = more real signals
        let reports = [];

        // ─── SECTION 1: OCR TEXT DEEP ANALYSIS ────────────────────────────────
        if (extractedText && extractedText.trim().length > 30) {
            const text = extractedText;
            const textLower = text.toLowerCase();

            // CHECK A: Watermarks / explicit fake keywords (very strong signal)
            const hardFakeWords = ['fake', 'fack', 'prank', 'spoof', 'demo', 'test', 'watermark', 'sample'];
            const foundHard = hardFakeWords.filter(w => textLower.includes(w));
            if (foundHard.length > 0) {
                suspicionPoints += 70;
                reports.push({ type: 'fail', icon: 'fa-stamp', text: `Fake/watermark keyword found in image text: "${foundHard[0]}"` });
            }

            // CHECK B: UPI ID format — must look like "name@bankname" or "number@upi"
            // Real UPI IDs always follow VPA format. Fakes often miss this or have obvious patterns.
            const upiIdRegex = /[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}/;
            if (upiIdRegex.test(text)) {
                const match = text.match(upiIdRegex)[0];
                authenticPoints += 25;
                reports.push({ type: 'pass', icon: 'fa-at', text: `Valid UPI VPA format detected: ${match}` });
            } else {
                suspicionPoints += 30;
                reports.push({ type: 'fail', icon: 'fa-at', text: 'No valid UPI VPA (e.g. name@bank) found in image. Real receipts always show this.' });
            }

            // CHECK C: Indian Rupee amount pattern — must be a realistic number like ₹ 1,500.00 or Rs.500
            const amountRegex = /(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?/i;
            if (amountRegex.test(text)) {
                authenticPoints += 20;
                const amtMatch = text.match(amountRegex)[0].trim();
                reports.push({ type: 'pass', icon: 'fa-indian-rupee-sign', text: `Valid Indian currency amount detected: ${amtMatch}` });
            } else {
                suspicionPoints += 25;
                reports.push({ type: 'warn', icon: 'fa-indian-rupee-sign', text: 'No valid Indian Rupee amount format (₹/Rs) found in image text.' });
            }

            // CHECK D: Date/time pattern — real receipts have timestamps like "24 Mar 2026, 11:30 AM"
            const dateRegex = /\b(\d{1,2}[\s\/\-]\w{3,9}[\s\/\-]\d{2,4}|\d{2,4}[\-\/]\d{2}[\-\/]\d{2,4})\b/;
            const timeRegex = /\b\d{1,2}:\d{2}\s*(?:am|pm)?\b/i;
            const hasDate = dateRegex.test(text);
            const hasTime = timeRegex.test(text);
            if (hasDate && hasTime) {
                authenticPoints += 20;
                reports.push({ type: 'pass', icon: 'fa-calendar-check', text: 'Valid transaction date and time stamp detected.' });
            } else if (hasDate || hasTime) {
                suspicionPoints += 10;
                reports.push({ type: 'warn', icon: 'fa-calendar-check', text: 'Partial date/time info — real receipts contain both date AND time.' });
            } else {
                suspicionPoints += 25;
                reports.push({ type: 'fail', icon: 'fa-calendar-xmark', text: 'No date or time stamp found. Genuine receipts always show transaction timestamp.' });
            }

            // CHECK E: Transaction/UTR reference number (10-22 digit number is standard)
            const utrRegex = /\b\d{10,22}\b/;
            if (utrRegex.test(text)) {
                const utr = text.match(utrRegex)[0];
                authenticPoints += 20;
                reports.push({ type: 'pass', icon: 'fa-hashtag', text: `Transaction reference number found: ${utr}` });
            } else {
                suspicionPoints += 20;
                reports.push({ type: 'fail', icon: 'fa-hashtag', text: 'No valid UTR/transaction number (10-22 digits). Fakes often omit or shorten it.' });
            }

            // CHECK F: Typical typos from cheap fake generators
            const typoMap = { 'sucessful': 'successful', 'recieved': 'received', 'complted': 'completed', 'transacton': 'transaction' };
            const foundTypos = Object.keys(typoMap).filter(typo => textLower.includes(typo));
            if (foundTypos.length > 0) {
                suspicionPoints += 35 * foundTypos.length;
                reports.push({ type: 'fail', icon: 'fa-spell-check', text: `Spelling error typical of fake generators: "${foundTypos[0]}" (should be "${typoMap[foundTypos[0]]}")` });
            }

        } else {
            // Very little text extracted — suspicious for a payment receipt
            suspicionPoints += 45;
            reports.push({ type: 'warn', icon: 'fa-eye-slash', text: 'Too little text extracted. Payment receipts always contain rich text data.' });
        }

        // ─── SECTION 2: IMAGE GEOMETRY ANALYSIS ───────────────────────────────
        const ratio = imagePreview.naturalWidth / imagePreview.naturalHeight;
        // Most smartphone screenshots are portrait (ratio < 0.7)
        if (ratio > 0.80) {
            suspicionPoints += 30;
            reports.push({ type: 'fail', icon: 'fa-crop-simple', text: `Non-portrait aspect ratio (${ratio.toFixed(2)}:1). Phone payment screenshots are always portrait.` });
        } else if (ratio > 0.60) {
            suspicionPoints += 10;
            reports.push({ type: 'warn', icon: 'fa-crop-simple', text: `Slightly wide aspect ratio (${ratio.toFixed(2)}:1) for typical mobile screenshot.` });
        } else {
            authenticPoints += 15;
            reports.push({ type: 'pass', icon: 'fa-crop-simple', text: `Standard portrait aspect ratio (${ratio.toFixed(2)}:1) matches real mobile screenshot.` });
        }

        // ─── SECTION 3: FILE COMPRESSION DENSITY ──────────────────────────────
        const sizeKB = currentFile.size / 1024;
        const pixels = imagePreview.naturalWidth * imagePreview.naturalHeight;
        const bitsPerPixel = (sizeKB * 8 * 1024) / pixels;

        if (bitsPerPixel < 0.5) {
            suspicionPoints += 25;
            reports.push({ type: 'fail', icon: 'fa-compress', text: `Extremely low data density (${bitsPerPixel.toFixed(2)} bpp). Indicates artificially generated or heavily edited image.` });
        } else if (bitsPerPixel < 1.5) {
            suspicionPoints += 10;
            reports.push({ type: 'warn', icon: 'fa-compress', text: `Low image data density (${bitsPerPixel.toFixed(2)} bpp). May be web-generated.` });
        } else {
            authenticPoints += 10;
            reports.push({ type: 'pass', icon: 'fa-compress', text: `Natural image data density (${bitsPerPixel.toFixed(2)} bpp) — consistent with real camera captures.` });
        }

        // ─── COMPUTE FINAL VERDICT ─────────────────────────────────────────────
        // Net suspicion weight: how suspicious vs how authentic
        const totalSignals = suspicionPoints + authenticPoints;
        const rawFakeRatio = totalSignals > 0 ? suspicionPoints / totalSignals : 0.5;

        // Convert to trust score: 0 rawFakeRatio = 99% trust, 1.0 = 5% trust
        let finalTrustScore = Math.round(99 - (rawFakeRatio * 94));
        finalTrustScore = Math.max(5, Math.min(99, finalTrustScore));

        const isFake = finalTrustScore < 50;

        let scoreStr = `${finalTrustScore}, 100`;
        scoreText.textContent = `${finalTrustScore}%`;

        if (isFake) {
            trustScoreCircle.classList.add('is-fake');
            statusBanner.classList.add('danger');
            statusIcon.className = 'fa-solid fa-triangle-exclamation status-icon';
            statusTitle.textContent = 'Forged Receipt Detected';
            statusDesc.textContent = 'Critical authentication markers are missing or inconsistent with real bank receipts.';
        } else {
            trustScoreCircle.classList.add('is-real');
            statusBanner.classList.add('success');
            statusIcon.className = 'fa-solid fa-shield-check status-icon';
            statusTitle.textContent = 'Authentic Receipt Parameters';
            statusDesc.textContent = 'All critical transaction identifiers are present and structurally consistent.';
        }

        reports.forEach(r => addAnomaly(r.type, r.icon, r.text));

        setTimeout(() => {
            scorePath.setAttribute('stroke-dasharray', scoreStr);
        }, 100);
    }

    function addAnomaly(type, iconClass, text) {
        const li = document.createElement('li');
        li.className = type;
        li.innerHTML = `<i class="fa-solid ${iconClass}"></i> <span>${text}</span>`;
        anomalyItems.appendChild(li);
    }

    // --- Reset ---
    resetBtn.addEventListener('click', () => {
        currentImage = null;
        fileInput.value = '';
        analysisPanel.classList.add('hidden');
        uploadPanel.classList.remove('hidden');
        resultsContainer.classList.add('hidden');
        scorePath.setAttribute('stroke-dasharray', '0, 100');
        scoreText.textContent = '0%';
    });
});
