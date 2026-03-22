const DB = {
    getChoristers: () => JSON.parse(localStorage.getItem('choir_choristers')) || [],
    saveChoristers: (data) => localStorage.setItem('choir_choristers', JSON.stringify(data)),
    
    getRecords: () => JSON.parse(localStorage.getItem('choir_records')) || [],
    saveRecords: (data) => localStorage.setItem('choir_records', JSON.stringify(data)),
};

// Yazarken dinamik olarak büyük harfe çevirme olayı
function enforceUppercase(e) {
    const el = e.target;
    // Cursor lokasyonunu kaybetmemek için:
    let start = el.selectionStart;
    let end = el.selectionEnd;
    el.value = el.value.replace(/i/g, 'İ').replace(/ı/g, 'I').toLocaleUpperCase('tr-TR');
    el.setSelectionRange(start, end);
}

// Güvenlik için yine de JS tarafında manuel temizleyici
function toUpperTR(str) {
    if (!str) return "";
    return str.replace(/i/g, 'İ').replace(/ı/g, 'I').toLocaleUpperCase('tr-TR');
}

function formatDateDisplay(dateStr) {
    if(!dateStr) return "";
    const p = dateStr.split('-');
    if(p.length === 3) return `${p[2]}.${p[1]}.${p[0]}`;
    return dateStr;
}

function getTodayString() {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

document.addEventListener('DOMContentLoaded', () => {
    // ADMIN KONTROLÜ
    const isAdmin = sessionStorage.getItem('koroAdmin') === 'true';

    // DOM Paneller
    const selectChorister = document.getElementById('chorister-select');
    const btnNewChorister = document.getElementById('btn-new-chorister');
    const inputRecordSong = document.getElementById('record-song');
    const inputRecordDate = document.getElementById('record-date');
    const btnAddRecord = document.getElementById('btn-add-record');

    // DOM Filtreler
    const inputFilterText = document.getElementById('filter-text');
    const inputFilterStart = document.getElementById('filter-date-start');
    const inputFilterEnd = document.getElementById('filter-date-end');
    const btnSearch = document.getElementById('btn-search');
    const btnClearSearch = document.getElementById('btn-clear-search');

    // DOM Tablo
    const tableBody = document.getElementById('table-body');

    // Modals
    const modalChorister = document.getElementById('chorister-modal');
    const inputNewChorister = document.getElementById('new-chorister-name');
    const btnSaveChorister = document.getElementById('save-chorister-btn');
    
    const modalEdit = document.getElementById('edit-modal');
    const inputEditId = document.getElementById('edit-record-id');
    const selectEditChorister = document.getElementById('edit-chorister-select');
    const inputEditSong = document.getElementById('edit-song-name');
    const inputEditDate = document.getElementById('edit-song-date');
    const btnUpdateRecord = document.getElementById('update-record-btn');

    // Excel, Print ve Admin Butonları
    const btnPrint = document.getElementById('btn-print');
    const btnExcel = document.getElementById('btn-excel');

    // ADMIN AYARLARI
    if (isAdmin) {
        document.getElementById('admin-add-panel').style.display = 'block';
        document.getElementById('btn-admin-login').style.display = 'none';
        document.getElementById('btn-admin-logout').style.display = 'inline-flex';
    } else {
        document.getElementById('col-actions-th').style.display = 'none';
    }

    document.getElementById('btn-admin-login').addEventListener('click', () => {
        const pass = prompt("Sadece koro başkanı kayıt yapabilir.\nLütfen şifreyi girin (Örn şifre: 1234):");
        if(pass === "1234") {
            sessionStorage.setItem('koroAdmin', 'true');
            window.location.reload();
        } else if(pass !== null) {
            alert("Şifre yanlış!");
        }
    });

    document.getElementById('btn-admin-logout').addEventListener('click', () => {
        sessionStorage.removeItem('koroAdmin');
        window.location.reload();
    });

    // Bütün inputlara Canlı Büyük Harf özelliğini ekle
    inputRecordSong.addEventListener('input', enforceUppercase);
    inputFilterText.addEventListener('input', enforceUppercase);
    inputNewChorister.addEventListener('input', enforceUppercase);
    inputEditSong.addEventListener('input', enforceUppercase);

    // Tarihi Bugüne ayarla
    inputRecordDate.value = getTodayString();

    function populateChoristerSelects() {
        const choristers = DB.getChoristers();
        choristers.sort((a,b) => a.name.localeCompare(b.name, 'tr-TR'));
        
        let options = '<option value="">-- Korist Seç --</option>';
        choristers.forEach(c => {options += `<option value="${c.id}">${c.name}</option>`;});
        
        selectChorister.innerHTML = options;
        selectEditChorister.innerHTML = options;
    }

    // Uygulamanın anlık filtrelenmiş verisini tutan global değişken (Excel için gerekli)
    let currentFilteredRecords = [];

    function renderTable(applyFilters = false) {
        const choristers = DB.getChoristers();
        let records = DB.getRecords();

        if (applyFilters) {
            const fText = toUpperTR(inputFilterText.value.trim());
            const fStart = inputFilterStart.value;
            const fEnd = inputFilterEnd.value;

            records = records.filter(r => {
                const c = choristers.find(c => c.id === r.choristerId);
                const cName = c ? c.name : "";
                
                let matchText = true;
                if (fText !== "") {
                    // Kelimeleri boşluklardan ayır ve her bir kelimenin isimde VEYA eserde geçip geçmediğini kontrol et
                    const searchTerms = fText.split(/\s+/);
                    const combinedStr = cName + ' ' + r.songName;
                    matchText = searchTerms.every(term => combinedStr.includes(term));
                }

                let matchStart = true;
                if (fStart !== "") matchStart = r.date >= fStart;

                let matchEnd = true;
                if (fEnd !== "") matchEnd = r.date <= fEnd;

                return matchText && matchStart && matchEnd;
            });
        }

        currentFilteredRecords = records; // Dışarı aktarma sistemleri içn kopyala

        // GRUPLAMA MANTIĞI: Verileri koristID'sine göre sepetlere ayır
        let grouped = {};
        records.forEach(r => {
            if(!grouped[r.choristerId]) grouped[r.choristerId] = [];
            grouped[r.choristerId].push(r);
        });

        // Her sepetin kendi içindeki eserlerini tarihe göre (en yeni en üstte) sırala
        for(let cid in grouped) {
            grouped[cid].sort((a,b) => new Date(b.date) - new Date(a.date));
        }

        // Sepetleri Korist İsmine Göre Alfabetik Sırala
        const sortedCids = Object.keys(grouped).sort((a,b) => {
            const cA = choristers.find(x => x.id == a)?.name || "";
            const cB = choristers.find(x => x.id == b)?.name || "";
            return cA.localeCompare(cB, 'tr-TR');
        });

        tableBody.innerHTML = '';

        if(sortedCids.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:30px; font-style:italic; color:var(--text-muted)">Kayıt bulunamadı.</td></tr>`;
            return;
        }

        // Satır Satır Dom'a Ekleme ve ROWSPAN (Hücre Birleştirme)
        sortedCids.forEach(cid => {
            const group = grouped[cid];
            const cName = choristers.find(x => x.id == cid)?.name || "Bilinmeyen Korist";

            group.forEach((r, index) => {
                const tr = document.createElement('tr');
                
                let actionsHTML = '';
                if(isAdmin) {
                    actionsHTML = `
                    <td class="action-td">
                        <div class="action-btns">
                            <button class="btn btn-outline edit-record-btn" data-id="${r.id}" style="padding:6px 12px; font-size:0.85rem">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button class="btn btn-danger delete-record-btn" data-id="${r.id}" style="padding:6px 12px; font-size:0.85rem">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </td>`;
                }

                // Sadece koristin ilk eserinde İSİM kolonunu yaratıp ROWSPAN ayarla
                let choristerColHtml = '';
                if(index === 0) {
                    choristerColHtml = `
                    <td rowspan="${group.length}" style="vertical-align: middle;">
                        <strong style="font-size:1.1rem; color:var(--gold);">${cName}</strong><br>
                        <span style="font-size:0.85rem; opacity:0.8;">Toplam ${group.length} Eser</span>
                    </td>`;
                }

                tr.innerHTML = `
                    ${choristerColHtml}
                    <td><i class="fas fa-music" style="color:var(--gold); font-size:0.8rem; margin-right:5px"></i> ${r.songName}</td>
                    <td><i class="far fa-calendar-alt" style="margin-right:5px; opacity:0.7"></i> ${formatDateDisplay(r.date)}</td>
                    ${actionsHTML}
                `;
                tableBody.appendChild(tr);
            });
        });

        // Buton eventlerini bağla
        document.querySelectorAll('.delete-record-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                if(confirm('Eser kaydını silmek istediğinize emin misiniz?')) {
                    const id = parseInt(e.currentTarget.getAttribute('data-id'));
                    deleteRecord(id);
                }
            });
        });

        document.querySelectorAll('.edit-record-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = parseInt(e.currentTarget.getAttribute('data-id'));
                openEditModal(id);
            });
        });
    }

    // KAYIT SİL/EKLE
    function deleteRecord(id) {
        let records = DB.getRecords();
        records = records.filter(r => r.id !== id);
        DB.saveRecords(records);
        renderTable(true);
    }

    function addRecord() {
        const cId = parseInt(selectChorister.value);
        if (!cId) { alert("Lütfen menüden bir korist seçiniz."); return; }
        
        const songObj = inputRecordSong.value.trim();
        if (!songObj) { alert("Lütfen denenen eser ismini yazınız."); return; }
        
        const dateObj = inputRecordDate.value;
        if (!dateObj) { alert("Lütfen tarihi seçiniz."); return; }

        const records = DB.getRecords();
        const newId = records.length > 0 ? Math.max(...records.map(r => r.id)) + 1 : 1;

        records.push({
            id: newId,
            choristerId: cId,
            songName: toUpperTR(songObj),
            date: dateObj
        });

        DB.saveRecords(records);
        
        inputRecordSong.value = '';
        inputRecordSong.focus();
        renderTable(true);
    }

    btnAddRecord.addEventListener('click', addRecord);

    // ARAMA
    btnSearch.addEventListener('click', () => renderTable(true));
    btnClearSearch.addEventListener('click', () => {
        inputFilterText.value = '';
        inputFilterStart.value = '';
        inputFilterEnd.value = '';
        renderTable(false);
    });

    // KORİST EKLEME MODALI
    btnNewChorister.addEventListener('click', () => {
        inputNewChorister.value = '';
        modalChorister.classList.add('active');
        setTimeout(() => inputNewChorister.focus(), 100);
    });
    document.getElementById('close-chorister-modal').addEventListener('click', () => modalChorister.classList.remove('active'));
    
    btnSaveChorister.addEventListener('click', () => {
        const name = toUpperTR(inputNewChorister.value.trim());
        if(!name) { alert("Lütfen Korist adı giriniz."); return; }

        const choristers = DB.getChoristers();
        const newId = choristers.length > 0 ? Math.max(...choristers.map(c => c.id)) + 1 : 1;
        choristers.push({ id: newId, name: name });
        DB.saveChoristers(choristers);

        populateChoristerSelects();
        selectChorister.value = newId; 
        modalChorister.classList.remove('active');
    });

    // GÜNCELLEME MODALI
    function openEditModal(recordId) {
        const records = DB.getRecords();
        const r = records.find(x => x.id === recordId);
        if(!r) return;

        inputEditId.value = r.id;
        selectEditChorister.value = r.choristerId;
        inputEditSong.value = r.songName;
        inputEditDate.value = r.date;

        modalEdit.classList.add('active');
        setTimeout(() => inputEditSong.focus(), 100);
    }
    document.getElementById('close-edit-modal').addEventListener('click', () => modalEdit.classList.remove('active'));

    btnUpdateRecord.addEventListener('click', () => {
        const id = parseInt(inputEditId.value);
        const cId = parseInt(selectEditChorister.value);
        const song = toUpperTR(inputEditSong.value.trim()); 
        const dateVal = inputEditDate.value;

        if(!cId || !song || !dateVal) { alert("Lütfen tüm alanları doldurunuz."); return; }

        let records = DB.getRecords();
        const idx = records.findIndex(x => x.id === id);
        if(idx !== -1) {
            records[idx].choristerId = cId;
            records[idx].songName = song;
            records[idx].date = dateVal;
            DB.saveRecords(records);
            renderTable(true);
            modalEdit.classList.remove('active');
        }
    });

    // Kısa Yollar & Kapamalar
    inputNewChorister.addEventListener('keydown', (e) => { if(e.key==='Enter') btnSaveChorister.click(); });
    inputRecordSong.addEventListener('keydown', (e) => { if(e.key==='Enter') btnAddRecord.click(); });
    inputFilterText.addEventListener('keydown', (e) => { if(e.key==='Enter') btnSearch.click(); });
    modalChorister.addEventListener('click', (e) => { if(e.target===modalChorister) modalChorister.classList.remove('active'); });
    modalEdit.addEventListener('click', (e) => { if(e.target===modalEdit) modalEdit.classList.remove('active'); });

    // === EXCEL ve PRINT ===
    btnPrint.addEventListener('click', () => { window.print(); });

    btnExcel.addEventListener('click', () => {
        // Excel'in Türkçe karakter sorunu yaşamaması için UTF-8 BOM ekliyoruz
        let csvContent = "\uFEFF"; 
        csvContent += "Korist Ismi;Denenen Eser;Tarih\n";

        const choristers = DB.getChoristers();
        // Sadece ekranda aratılıp daraltılmış kayıtların çıktısını alınması mantıklıdır
        currentFilteredRecords.forEach(r => {
            const cName = choristers.find(c => c.id === r.choristerId)?.name || 'Bilinmiyor';
            const dateDisp = formatDateDisplay(r.date);
            csvContent += `"${cName}";"${r.songName}";"${dateDisp}"\n`;
        });

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `Koro_Eser_Listesi_${getTodayString()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    });

    // Başlangıç Çalıştırması
    populateChoristerSelects();
    renderTable();
});
