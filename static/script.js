document.addEventListener('DOMContentLoaded', function () {
    const form = document.getElementById('scanForm');
    const loading = document.getElementById('loading');
    const status = document.getElementById('status');
    const progressSection = document.getElementById('progress');
    const spiderProgress = document.getElementById('spiderProgress');
    const spiderProgressBar = document.getElementById('spiderProgressBar');
    const activeScanProgress = document.getElementById('activeScanProgress');
    const activeScanProgressBar = document.getElementById('activeScanProgressBar');
    const resultsContainer = document.getElementById('resultsContainer');
    const resultsTableBody = document.querySelector('#resultsTable tbody');
    const downloadPdfBtn = document.getElementById('downloadPdfBtn');

    // Ensure all elements exist
    if (!form || !status || !loading || !progressSection || !spiderProgress || !spiderProgressBar ||
        !activeScanProgress || !activeScanProgressBar || !resultsContainer || !resultsTableBody || !downloadPdfBtn) {
        console.error("One or more HTML elements not found. Check your IDs in HTML.");
        return;
    }

    form.addEventListener('submit', async function (e) {
        e.preventDefault();
        const targetUrl = document.getElementById('targetUrl').value.trim();
        if (!targetUrl) {
            alert("Please enter a valid URL");
            return;
        }

        status.textContent = "Starting scan...";
        loading.classList.remove('d-none');
        progressSection.style.display = 'block';
        resultsContainer.style.display = 'none';
        downloadPdfBtn.style.display = 'none';
        spiderProgress.textContent = '0%';
        spiderProgressBar.style.width = '0%';
        activeScanProgress.textContent = '0%';
        activeScanProgressBar.style.width = '0%';

        try {
            // Start Spider Scan
            let spiderRes = await fetch('/start_spider', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ target_url: targetUrl })
            });
            if (!spiderRes.ok) throw new Error('Failed to start spider scan.');
            let spiderData = await spiderRes.json();
            const spiderId = spiderData.spider_id;

            // Track Spider Progress
            let spiderDone = false;
            while (!spiderDone) {
                let res = await fetch(`/spider_progress?scan_id=${spiderId}`);
                if (!res.ok) throw new Error('Failed to fetch spider progress.');
                let data = await res.json();
                spiderProgress.textContent = data.progress + "%";
                spiderProgressBar.style.width = data.progress + "%";
                if (parseInt(data.progress) >= 100) spiderDone = true;
                await new Promise(r => setTimeout(r, 1000));
            }

            // Start Active Scan
            let ascanRes = await fetch('/start_ascan', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ target_url: targetUrl })
            });
            if (!ascanRes.ok) throw new Error('Failed to start active scan.');
            let ascanData = await ascanRes.json();
            const ascanId = ascanData.ascan_id;

            // Track Active Scan Progress
            let ascanDone = false;
            while (!ascanDone) {
                let res = await fetch(`/ascan_progress?scan_id=${ascanId}`);
                if (!res.ok) throw new Error('Failed to fetch active scan progress.');
                let data = await res.json();
                activeScanProgress.textContent = data.progress + "%";
                activeScanProgressBar.style.width = data.progress + "%";
                if (parseInt(data.progress) >= 100) ascanDone = true;
                await new Promise(r => setTimeout(r, 1000));
            }

            // Fetch Final Results
            let resultsRes = await fetch(`/scan_results?url=${encodeURIComponent(targetUrl)}`);
            if (!resultsRes.ok) throw new Error('Failed to fetch scan results.');
            let results = await resultsRes.json();

            resultsTableBody.innerHTML = '';
            results.forEach((item, index) => {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${index + 1}</td>
                    <td>${item.alert}</td>
                    <td>${item.risk}</td>
                `;
                resultsTableBody.appendChild(row);
            });

            resultsContainer.style.display = 'block';
            downloadPdfBtn.style.display = 'inline-block';
            status.textContent = "Scan completed successfully!";
        } catch (err) {
            console.error(err);
            status.textContent = "An error occurred: " + err.message;
        } finally {
            loading.classList.add('d-none');
        }
    });

    // Download PDF
    downloadPdfBtn.addEventListener('click', function () {
        const doc = new jsPDF();
        doc.text("Web Vulnerability Scan Results", 10, 10);
        html2canvas(resultsContainer).then(canvas => {
            const imgData = canvas.toDataURL('image/png');
            const imgWidth = 190;
            const imgHeight = canvas.height * imgWidth / canvas.width;
            doc.addImage(imgData, 'PNG', 10, 20, imgWidth, imgHeight);
            doc.save('scan_results.pdf');
        });
    });
});
