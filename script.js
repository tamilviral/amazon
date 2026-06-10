// Firebase Configuration
const firebaseConfig = {
    apiKey: "AIzaSyDDe4h05tCfkSfM5qF8DL7UhJEE0At71b8",
    authDomain: "fir-f168e.firebaseapp.com",
    databaseURL: "https://fir-f168e-default-rtdb.firebaseio.com",
    projectId: "fir-f168e",
    storageBucket: "fir-f168e.firebasestorage.app",
    messagingSenderId: "865660331764",
    appId: "1:865660331764:web:59b232ab424eace7a760a1"
};

// Initialize Firebase
if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const db = firebase.database();

// Global State
let tempEntries = [];
let permEntries = [];
let paymentHistory = [];
let availableOffers = [];
let promoRegLimit = 100;
let promoPrice = 1;
let promoTitle = "Win the all-new <br> iPhone 17";
let promoDesc = "Random winner selected daily. Just pay ₹1 to enter the lucky draw!";
let promoImage = "https://images.unsplash.com/photo-1605236453806-6ff36851218e?auto=format&fit=crop&w=600&q=80";
let winnerDrawn = false;
let winnerId = '';
let globalOfferId = '';
let drawInProgress = false;
let publicSlotInterval = null;
let adminPassword = 'MTIzNDU2'; // Obfuscated
let adminUsername = 'YWRtaW4='; // Obfuscated

let currentIp = "Unknown";
let deviceName = "Unknown";

function getDeviceName() {
    const ua = navigator.userAgent;
    if (/android/i.test(ua)) return "Android";
    if (/iPad|iPhone|iPod/.test(ua) && !window.MSStream) return "iOS";
    if (/Windows NT/.test(ua)) return "Windows";
    if (/Mac OS X/.test(ua)) return "Mac";
    return "Other";
}
deviceName = getDeviceName();

fetch('https://api.ipify.org?format=json')
    .then(r => r.json())
    .then(data => currentIp = data.ip)
    .catch(e => console.error("IP Fetch Error:", e));

// Wait for Firebase to load settings before doing anything complex on index/admin
function initApp() {
    db.ref('settings').on('value', (snapshot) => {
        const data = snapshot.val();
        if (data) {
            promoRegLimit = parseInt(data.regLimit) || 100;
            promoPrice = parseInt(data.promoPrice) || 1;
            promoTitle = data.promoTitle || "Win the all-new <br> iPhone 17";
            promoDesc = data.promoDesc || "Random winner selected daily. Just pay ₹1 to enter the lucky draw!";
            promoImage = data.promoImage || "https://images.unsplash.com/photo-1605236453806-6ff36851218e?auto=format&fit=crop&w=600&q=80";
            winnerDrawn = data.winnerDrawn === 'true' || data.winnerDrawn === true;
            winnerId = data.winnerId || '';
            globalOfferId = data.offerId || '';
            drawInProgress = data.drawInProgress === 'true' || data.drawInProgress === true;
            if (data.adminPassword) adminPassword = data.adminPassword;
            if (data.adminUsername) adminUsername = data.adminUsername;
        } else {
            // Seed defaults
            db.ref('settings').set({
                regLimit: 100,
                promoPrice: 1,
                promoTitle: "Win the all-new <br> iPhone 17",
                promoDesc: "Random winner selected daily. Just pay ₹1 to enter the lucky draw!",
                promoImage: "https://images.unsplash.com/photo-1605236453806-6ff36851218e?auto=format&fit=crop&w=600&q=80",
                winnerDrawn: false,
                winnerId: '',
                adminPassword: 'MTIzNDU2',
                adminUsername: 'YWRtaW4='
            });
        }

        // Update UI based on settings changes
        if (document.getElementById('limitBanner')) updateLimitBanner();
        if (document.getElementById('startDrawBtn')) checkDrawState();
        if (document.getElementById('promoPriceInput')) {
            document.getElementById('promoPriceInput').value = promoPrice;
            if (document.getElementById('offerTitleInput')) document.getElementById('offerTitleInput').value = promoTitle.replace(/<br>/g, '');
            if (document.getElementById('offerDescInput')) document.getElementById('offerDescInput').value = promoDesc;
            if (document.getElementById('offerImageInput')) document.getElementById('offerImageInput').value = promoImage;
        }
        updateOfferUI();
        if (document.getElementById('profileContent')) loadProfile();
    }, (error) => {
        console.error("Settings Read Error:", error);
    });

    db.ref('temp_entries').on('value', (snapshot) => {
        const data = snapshot.val();
        tempEntries = [];
        if (data) {
            Object.keys(data).forEach(key => {
                if (data[key]) tempEntries.push(data[key]);
            });
        }
        triggerDataRefresh();
    }, (error) => {
        console.error("Temp Entries Read Error:", error);
    });

    db.ref('perm_entries').on('value', (snapshot) => {
        const data = snapshot.val();
        permEntries = [];
        if (data) {
            Object.keys(data).forEach(key => {
                if (data[key]) permEntries.push(data[key]);
            });
        }
        triggerDataRefresh();
    }, (error) => {
        console.error("Perm Entries Read Error:", error);
    });

    db.ref('payment_history').on('value', (snapshot) => {
        const data = snapshot.val();
        paymentHistory = [];
        if (data) {
            Object.keys(data).forEach(key => {
                if (data[key]) paymentHistory.push(data[key]);
            });
        }
        triggerDataRefresh();
        if (document.getElementById('historyEntriesBody')) renderHistoryTable();
    }, (error) => {
        console.error("Payment History Read Error:", error);
    });

    db.ref('offers').on('value', (snapshot) => {
        const data = snapshot.val();
        availableOffers = [];
        if (data) {
            Object.keys(data).forEach(key => {
                if (data[key]) availableOffers.push(data[key]);
            });
        }
        if (document.getElementById('profileContent')) loadProfile();
        if (document.getElementById('adminOfferHistoryBody')) renderAdminOfferHistory();
    }, (error) => {
        console.error("Offers Read Error:", error);
    });
}

function triggerDataRefresh() {
    if (document.getElementById('entriesBody') || document.getElementById('tempEntriesBody')) {
        loadAdminEntries();
    }
    if (document.getElementById('limitBanner')) {
        updateLimitBanner();
    }
    if (document.getElementById('profileContent')) {
        loadProfile();
    }
    if (document.getElementById('applicantsList')) {
        renderOfferApplicants();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    initApp();
    if (document.getElementById('startDrawBtn')) checkDrawState();

    // Auth Check & Restore Admin Tab
    if (document.getElementById('adminLoginWrapper')) {
        checkAdminAuth();

        const savedTab = localStorage.getItem('activeAdminTab');
        if (savedTab) {
            const btn = Array.from(document.querySelectorAll('.sidebar-btn')).find(b => b.getAttribute('onclick') && b.getAttribute('onclick').includes(savedTab));
            switchAdminTab(savedTab, btn);
        }
    }

    // Restore Public Tab
    const savedPublicTab = localStorage.getItem('activePublicTab');
    if (savedPublicTab && document.getElementById('tabRegister')) {
        switchTab(savedPublicTab);
    }
});

// Settings & Limit Banner
function getRegistrationLimit(offerId = globalOfferId) {
    if (!offerId) return promoRegLimit || 100;
    const offer = availableOffers.find(o => o.id === offerId);
    if (offer && offer.maxUsers) return parseInt(offer.maxUsers, 10);
    return promoRegLimit || 100;
}

function updateLimitBanner() {
    const banner = document.getElementById('limitBanner');
    const spotsSpan = document.getElementById('spotsLeft');
    const formBtn = document.querySelector('#entryForm .btn-submit') || document.querySelector('#entryForm .btn');
    if (!banner) return;

    const currentTemp = tempEntries.filter(u => !u.gameId || u.gameId === globalOfferId).length;
    const currentPerm = permEntries.filter(u => !u.gameId || u.gameId === globalOfferId).length;

    let remaining = getRegistrationLimit(globalOfferId) - (currentTemp + currentPerm);
    if (spotsSpan) spotsSpan.innerText = Math.max(0, remaining);

    if (winnerDrawn) {
        banner.style.display = 'block';
        banner.style.borderLeftColor = '#888';
        banner.style.background = 'rgba(0, 0, 0, 0.05)';
        banner.style.color = '#555';
        banner.innerHTML = "🏆 This offer has successfully ended! Waiting for a new offer to be published.";

        document.querySelectorAll('#entryForm input, #entryForm textarea').forEach(el => el.disabled = true);
        if (formBtn) {
            formBtn.disabled = true;
            formBtn.innerText = "Offer Completed";
            formBtn.style.background = '#888';
        }
    } else if (remaining <= 0) {
        banner.style.display = 'block';
        banner.style.borderLeftColor = 'var(--danger)';
        banner.style.background = 'rgba(204, 12, 57, 0.1)';
        banner.style.color = 'var(--danger)';
        banner.innerHTML = "Sorry, this offer is completely Sold Out!";

        document.querySelectorAll('#entryForm input, #entryForm textarea').forEach(el => el.disabled = true);
        if (formBtn) {
            formBtn.disabled = true;
            formBtn.innerText = "Offer Sold Out";
            formBtn.style.background = '#888';
        }
    } else {
        banner.style.display = 'none';

        // Re-enable form if it was disabled
        document.querySelectorAll('#entryForm input, #entryForm textarea').forEach(el => el.disabled = false);
        if (formBtn) {
            formBtn.disabled = false;
            formBtn.innerText = "Enter now";
            formBtn.style.background = 'var(--primary-color)';
        }
    }
}

function updateOfferUI() {
    // Update Offer Text & Image
    const hTitle = document.getElementById('heroTitle');
    const hDesc = document.getElementById('heroDesc');
    const hImg = document.getElementById('heroImg');

    if (hTitle) hTitle.innerHTML = promoTitle;
    if (hDesc) hDesc.innerHTML = promoDesc;
    if (hImg) hImg.src = promoImage;

    // Update text elements across pages
    const idsToUpdate = ['heroPrice', 'tabPrice', 'payAmountText', 'titlePrice'];
    idsToUpdate.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerText = promoPrice;
    });

    // Update button text specifically for index.html
    const payBtn = document.getElementById('btnPaySubmit');
    if (payBtn && payBtn.querySelector('span')) {
        payBtn.querySelector('span').innerText = promoPrice;
    }

    // Update QR Code Amount
    const qrImg = document.getElementById('qrCodeImg');
    if (qrImg) {
        // Find existing amount and replace it in the URL
        const currentSrc = qrImg.src;
        const newSrc = currentSrc.replace(/%26am%3D[0-9.]+%26/, `%26am%3D${promoPrice}.00%26`);
        if (currentSrc !== newSrc) {
            qrImg.src = newSrc;
        }
    }
}



// Pincode Auto-fill
const pincodeInput = document.getElementById('pincode');
if (pincodeInput) {
    pincodeInput.addEventListener('input', async function() {
        const pincode = this.value.trim();
        if (pincode.length === 6 && /^\d+$/.test(pincode)) {
            try {
                const response = await fetch(`https://api.postalpincode.in/pincode/${pincode}`);
                const data = await response.json();
                if (data && data[0] && data[0].Status === 'Success') {
                    const postOffice = data[0].PostOffice[0];
                    document.getElementById('district').value = postOffice.District || '';
                    document.getElementById('taluk').value = postOffice.Block || postOffice.Taluk || postOffice.District || '';
                } else {
                    document.getElementById('district').value = '';
                    document.getElementById('taluk').value = '';
                }
            } catch (error) {
                console.error('Error fetching pincode data:', error);
            }
        } else {
            const dist = document.getElementById('district');
            const tal = document.getElementById('taluk');
            if(dist) dist.value = '';
            if(tal) tal.value = '';
        }
    });
}

// Form Submission (index.html)
const entryForm = document.getElementById('entryForm');
if (entryForm) {
    entryForm.addEventListener('submit', async function (e) {
        e.preventDefault();

        const maxLimit = getRegistrationLimit();
        if ((tempEntries.length + permEntries.length) >= maxLimit) {
            Swal.fire('Limit Reached', `Sorry, the maximum registration limit of ${maxLimit} users has been reached!`, 'warning');
            return;
        }

        const emailInput = document.getElementById('email').value.trim();
        const mobileInput = document.getElementById('mobile').value.trim();

        const isDuplicate = tempEntries.some(u => (u.email === emailInput || u.mobile === mobileInput || u.ipAddress === currentIp || (u.deviceName === deviceName && deviceName !== "Unknown" && deviceName !== "Other")) && u.gameId === globalOfferId) ||
            permEntries.some(u => (u.email === emailInput || u.mobile === mobileInput || u.ipAddress === currentIp || (u.deviceName === deviceName && deviceName !== "Unknown" && deviceName !== "Other")) && u.gameId === globalOfferId);

        if (isDuplicate) {
            Swal.fire('Error', "An entry with this Email, Mobile Number, or Device/IP already exists for this offer! Please use the 'Check Status (Login)' tab.", 'error');
            return;
        }

        const userId = Date.now().toString();
        const userDetails = {
            id: userId,
            date: new Date().toLocaleString(),
            name: document.getElementById('name').value,
            email: emailInput,
            mobile: mobileInput,
            pincode: document.getElementById('pincode') ? document.getElementById('pincode').value : '',
            district: document.getElementById('district') ? document.getElementById('district').value : '',
            taluk: document.getElementById('taluk') ? document.getElementById('taluk').value : '',
            address: document.getElementById('address') ? document.getElementById('address').value : '',
            photo: '',
            gameId: globalOfferId,
            ipAddress: currentIp,
            deviceName: deviceName,
            paymentStatus: 'Success'
        };

        const historyId = Date.now().toString() + "_H";
        const historyDetails = {
            id: historyId,
            userId: userId,
            date: userDetails.date,
            name: userDetails.name,
            email: userDetails.email,
            mobile: userDetails.mobile,
            promoTitle: promoTitle.replace(/<br>/g, ' '),
            promoPrice: promoPrice,
            gameId: globalOfferId,
            paymentStatus: 'Success'
        };

        try {
            // Save directly to Permanent Entries
            await db.ref('perm_entries/' + userId).set(userDetails);
            await db.ref('payment_history/' + historyId).set(historyDetails);

            localStorage.setItem('currentUserId', userId);
            localStorage.setItem('currentUserEmail', emailInput);
            localStorage.setItem('currentUserMobile', mobileInput);
            window.location.href = 'share.html';
        } catch (error) {
            console.error("Firebase Error:", error);
            Swal.fire('Database Error', "Could not save entry. Make sure your Firebase Realtime Database Rules allow read/write access!\n\nError details: " + error.message, 'error');
        }
    });
}

// Tab logic
function switchTab(tab) {
    const tabReg = document.getElementById('tabRegister');
    const tabLog = document.getElementById('tabLogin');
    const formReg = document.getElementById('entryForm');
    const formLog = document.getElementById('loginForm');

    if (!tabReg || !tabLog || !formReg || !formLog) return;

    if (tab === 'register') {
        tabReg.classList.add('active');
        tabLog.classList.remove('active');
        formReg.style.display = 'block';
        formLog.style.display = 'none';
    } else {
        tabLog.classList.add('active');
        tabReg.classList.remove('active');
        formLog.style.display = 'block';
        formReg.style.display = 'none';
    }

    localStorage.setItem('activePublicTab', tab);
}

// User Login (index.html)
const loginForm = document.getElementById('loginForm');
if (loginForm) {
    loginForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const email = document.getElementById('loginEmail').value.trim();
        const mobile = document.getElementById('loginMobile').value.trim();

        let user = tempEntries.find(u => u.email === email && u.mobile === mobile) ||
            permEntries.find(u => u.email === email && u.mobile === mobile) ||
            paymentHistory.find(u => u.email === email && u.mobile === mobile);

        if (user) {
            localStorage.setItem('currentUserId', user.id);
            localStorage.setItem('currentUserEmail', email);
            localStorage.setItem('currentUserMobile', mobile);
            window.location.href = 'profile.html';
        } else {
            document.getElementById('userLoginError').style.display = 'block';
        }
    });
}

// Logout
function userLogout() {
    localStorage.removeItem('currentUserId');
    window.location.href = 'index.html';
}

// Profile Page Load (profile.html)
document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('profileContent')) {
        setTimeout(() => {
            if (tempEntries.length === 0 && permEntries.length === 0) loadProfile();
        }, 1500);
    }
    if (document.getElementById('confirmPaymentBtn')) {
        initPaymentPage();
    }
});

function loadProfile() {
    const profileContent = document.getElementById('profileContent');
    const userId = localStorage.getItem('currentUserId');
    const userEmail = localStorage.getItem('currentUserEmail');
    const userMobile = localStorage.getItem('currentUserMobile');

    const user = tempEntries.find(u => u.id === userId) || permEntries.find(u => u.id === userId);

    let activeEntryHtml = '';

    if (!user) {
        if (winnerDrawn) {
            activeEntryHtml = `
                <div style="background: rgba(0,0,0,0.02); border: 1px dashed #ccc; padding: 30px; border-radius: 12px; text-align: center; margin-bottom: 30px;">
                    <h2 style="color: #666; margin-bottom: 15px;">🏆 Offer Completed</h2>
                    <p style="margin-bottom: 0; color: #888; font-size: 15px;">The current draw for <strong>${promoTitle.replace(/<br>/g, ' ')}</strong> has ended. Waiting for a new offer to be published!</p>
                </div>
            `;
        } else {
            activeEntryHtml = `
                <div style="background: rgba(255,153,0,0.05); border: 1px solid rgba(255,153,0,0.3); padding: 30px; border-radius: 12px; text-align: center; margin-bottom: 30px;">
                    <h2 style="color: #f90; margin-bottom: 15px;">No Active Entry Found</h2>
                    <p style="margin-bottom: 25px; color: #888; font-size: 15px;">You haven't joined the current draw for <strong>${promoTitle.replace(/<br>/g, ' ')}</strong> yet.</p>
                    <button onclick="joinCurrentDraw()" class="btn" style="background: linear-gradient(135deg, #f90, #ff6600); border: none; padding: 12px 30px; border-radius: 30px; font-weight: bold; font-size: 16px; cursor: pointer; box-shadow: 0 4px 15px rgba(255,153,0,0.3); color: #fff;">
                        Join Now
                    </button>
                </div>
            `;
        }
    } else {
        const isDrawn = winnerDrawn;
        let drawStatusHtml = '';

        if (publicSlotInterval) {
            clearInterval(publicSlotInterval);
            publicSlotInterval = null;
        }

        if (drawInProgress) {
            drawStatusHtml = `
                <div style="margin-top: 30px; padding: 30px; background: rgba(0,0,0,0.05); border-radius: 12px; border: 2px solid var(--primary-color); text-align: center;">
                    <h3 style="color: var(--secondary-color); margin-bottom: 15px; font-size: 24px;">🔴 LIVE DRAW IN PROGRESS</h3>
                    <p style="margin-bottom: 20px;">The system is currently randomly selecting a winner! Good luck!</p>
                    <div class="slot-machine" style="margin: 0 auto;">
                        <div class="slot-display flashing" id="publicSlotDisplay" style="color: #000;">USR-000000</div>
                    </div>
                </div>
            `;

            // Start local animation for public view
            publicSlotInterval = setInterval(() => {
                const display = document.getElementById('publicSlotDisplay');
                if (display) {
                    const randomId = Math.floor(100000 + Math.random() * 900000);
                    display.innerText = 'USR-' + randomId;
                }
            }, 100);
        } else if (isDrawn) {
            const nextOfferNotification = `
                <div style="margin-top: 25px; padding: 22px; background: linear-gradient(135deg, rgba(255,153,0,0.08), rgba(255,51,102,0.08)); border-radius: 12px; border: 1px dashed var(--primary-color); text-align: center; box-shadow: 0 4px 15px rgba(0,0,0,0.03);">
                    <h3 style="color: var(--secondary-color); margin-bottom: 8px; font-size: 18px;">🚀 Next Exciting Offer Coming Soon!</h3>
                    <p style="color: #666; font-size: 14px; margin-bottom: 16px; line-height: 1.5;">We are preparing a brand new lucky draw. Keep checking your profile to be the first to join!</p>
                    <a href="https://api.whatsapp.com/send?text=I%20just%20participated%20in%20an%20amazing%20lucky%20draw%20for%20an%20iPhone!%20Check%20it%20out!" target="_blank" class="btn" style="background: #25D366; border: none; padding: 10px 24px; border-radius: 30px; font-weight: 700; font-size: 14px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; text-decoration: none; color: #fff; box-shadow: 0 4px 10px rgba(37,211,102,0.3);">
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor" viewBox="0 0 16 16"><path d="M13.601 2.326A7.854 7.854 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.933 7.933 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93A7.898 7.898 0 0 0 13.6 2.326zM7.994 14.521a6.573 6.573 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.557 6.557 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592zm3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.729.729 0 0 0-.529.247c-.182.198-.691.677-.691 1.654 0 .977.71 1.916.81 2.049.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232z"/></svg>
                        Share via WhatsApp
                    </a>
                </div>
            `;

            if (winnerId === user.id) {
                drawStatusHtml = `
                    <div style="margin-top: 30px; padding: 20px; background: rgba(40, 167, 69, 0.1); border-radius: 8px; border-left: 4px solid var(--success);">
                        <h3 style="color: var(--success); margin-bottom: 10px;">🎉 CONGRATULATIONS! 🎉</h3>
                        <p><strong>You are the lucky winner!</strong> You have won the <strong>${promoTitle.replace(/<br>/g, '')}</strong>. Our team will contact you shortly using your registered mobile number.</p>
                    </div>
                    ${nextOfferNotification}
                `;
            } else {
                const winner = permEntries.find(u => u.id === winnerId);
                const winnerName = winner ? maskData(winner.name, 'name') : 'Unknown';
                const winnerIdShort = winner ? 'USR-' + winner.id.slice(-6) : '';

                drawStatusHtml = `
                    <div style="margin-top: 30px; padding: 20px; background: rgba(220, 53, 69, 0.1); border-radius: 8px; border-left: 4px solid var(--danger);">
                        <h3 style="color: var(--danger); margin-bottom: 10px;">Draw Completed</h3>
                        <p>The <strong>${promoTitle.replace(/<br>/g, '')}</strong> was won by <strong>${winnerName} (${winnerIdShort})</strong>. Unfortunately, you did not win this time. Better luck in the next promo!</p>
                    </div>
                    ${nextOfferNotification}
                `;
            }
        } else {
            if (user.paymentStatus === 'Success') {
                drawStatusHtml = `
                    <div style="margin-top: 30px; padding: 20px; background: rgba(255, 153, 0, 0.1); border-radius: 8px; border-left: 4px solid var(--primary-color);">
                        <h3 style="color: var(--secondary-color); margin-bottom: 10px;">Draw Status: Registered</h3>
                        <p>You are officially entered into the draw! Winners are announced daily via email and SMS. Keep your fingers crossed!</p>
                    </div>
                `;
            } else {
                drawStatusHtml = `
                    <div style="margin-top: 30px; padding: 20px; background: rgba(220, 53, 69, 0.1); border-radius: 8px; border-left: 4px solid var(--danger);">
                        <h3 style="color: var(--danger); margin-bottom: 10px;">Registration Pending</h3>
                        <p>Your entry is not finalized yet. Please contact support.</p>
                    </div>
                `;
            }
        }

        const shortId = 'USR-' + user.id.slice(-6);
        activeEntryHtml = `
            <div style="display: flex; align-items: center; gap: 18px; margin-bottom: 24px;">
                <div style="flex: 1;">
                    <h2 style="margin-bottom: 2px;">My Active Entry <span style="color: #888; font-size: 16px;">(#${shortId})</span></h2>
                    <span class="status-badge ${user.paymentStatus === 'Success' ? 'status-success' : 'status-pending'}">
                        Status: ${user.paymentStatus}
                    </span>
                </div>
                <img src="${promoImage}" alt="Offer" style="width: 70px; height: 70px; object-fit: cover; border-radius: 12px; border: 2px solid var(--border-color); flex-shrink: 0;">
            </div>
            <div style="background: #fafafa; padding: 20px; border-radius: 8px; border: 1px solid var(--border-color);">
                <p><strong>Name:</strong> ${user.name}</p>
                <p><strong>Email:</strong> ${user.email}</p>
                <p><strong>Mobile:</strong> ${user.mobile}</p>
                <p><strong>Loc:</strong> ${user.pincode ? user.pincode + ' (' + user.district + ')' : user.address}</p>
                <p><strong>Device/IP:</strong> ${user.deviceName || 'N/A'} - ${user.ipAddress || 'N/A'}</p>
                <p><strong>Entry Date:</strong> ${user.date}</p>
            </div>
            ${drawStatusHtml}
        `;
    }

    // Generate History Table
    let historyHtml = `
        <div style="margin-top: 40px; border-top: 1px solid #ddd; padding-top: 20px;">
            <h2>My Past Offers</h2>
            <div style="overflow-x: auto; margin-top: 15px;">
                <table style="width: 100%; border-collapse: collapse; min-width: 600px; text-align: left;">
                    <thead>
                        <tr style="background: var(--primary-color); color: white;">
                            <th style="padding: 10px;">Date</th>
                            <th style="padding: 10px;">Offer</th>
                            <th style="padding: 10px;">Status</th>
                        </tr>
                    </thead>
                    <tbody>
    `;

    const userHistory = paymentHistory.filter(h => h.email === userEmail && h.mobile === userMobile);

    if (userHistory.length === 0) {
        historyHtml += `<tr><td colspan="4" style="padding: 15px; text-align: center; color: #666;">No past offers found.</td></tr>`;
    } else {
        userHistory.forEach(h => {
            historyHtml += `
                <tr style="border-bottom: 1px solid #ddd;">
                    <td style="padding: 10px;">${h.date}</td>
                    <td style="padding: 10px;">${h.promoTitle}</td>
                    <td style="padding: 10px;">
                        <span class="status-badge ${h.paymentStatus === 'Success' ? 'status-success' : (h.paymentStatus === 'Rejected' ? 'status-rejected' : 'status-pending')}" style="padding: 2px 6px; font-size: 12px;">${h.paymentStatus}</span>
                    </td>
                </tr>
            `;
        });
    }

    // Generate Available Offers Table
    let availableOffersHtml = `
        <div style="margin-top: 40px; border-top: 1px solid #ddd; padding-top: 20px;">
            <h2>Available New Offers</h2>
            <div style="overflow-x: auto; margin-top: 15px;">
                <table style="width: 100%; border-collapse: collapse; min-width: 600px; text-align: left;">
                    <thead>
                        <tr style="background: #232f3e; color: white;">
                            <th style="padding: 10px;">Game ID</th>
                            <th style="padding: 10px;">Date Published</th>
                            <th style="padding: 10px;">Offer</th>
                            <th style="padding: 10px;">Action</th>
                        </tr>
                    </thead>
                    <tbody>
    `;

    const openOffers = availableOffers.filter(offer => !offer.winnerId);

    if (openOffers.length === 0) {
        availableOffersHtml += `<tr><td colspan="5" style="padding: 15px; text-align: center; color: #666;">No new offers available right now.</td></tr>`;
    } else {
        openOffers.forEach(offer => {
            const existingEntry = paymentHistory.find(h => h.email === userEmail && h.mobile === userMobile && h.gameId === offer.id);
            let actionHtml = `<button onclick="joinSpecificOffer('${offer.id}')" class="btn" style="padding: 6px 12px; font-size: 13px; background: #f90; border: none; color: white; border-radius: 4px; cursor: pointer;">Join Now</button>`;

            if (existingEntry) {
                actionHtml = `<span style="color: #888; font-size: 13px;">Already Joined</span>`;
            }

            availableOffersHtml += `
                <tr style="border-bottom: 1px solid #ddd;">
                    <td style="padding: 10px; font-weight: bold; color: var(--primary-color);">${offer.id}</td>
                    <td style="padding: 10px;">${offer.datePublished || 'N/A'}</td>
                    <td style="padding: 10px;">
                        <div style="display: flex; align-items: center; gap: 10px;">
                            <img src="${offer.promoImage}" style="width: 40px; height: 40px; border-radius: 6px; object-fit: cover;">
                            <div>
                                <strong>${offer.promoTitle}</strong>
                                <div style="font-size: 12px; color: #666;">${offer.promoDesc}</div>
                            </div>
                        </div>
                    </td>
                    <td style="padding: 10px;">
                        ${actionHtml}
                    </td>
                </tr>
            `;
        });
    }

    availableOffersHtml += `</tbody></table></div></div>`;

    historyHtml += `</tbody></table></div></div>`;

    profileContent.innerHTML = activeEntryHtml + availableOffersHtml + historyHtml;
}

function resumePayment(id) {
    localStorage.setItem('currentUserId', id);
    window.location.href = 'payment.html';
}

// Join Current Draw (For Registered Users)
async function joinCurrentDraw() {
    const userEmail = localStorage.getItem('currentUserEmail');
    const userMobile = localStorage.getItem('currentUserMobile');

    if (!userEmail || !userMobile) {
        Swal.fire('Error', 'Session expired. Please login again.', 'error');
        window.location.href = 'index.html';
        return;
    }

    if (winnerDrawn) {
        Swal.fire('Offer Ended', 'This offer has already successfully concluded. Please wait for a new offer to be published.', 'error');
        return;
    }

    const currentTemp = tempEntries.filter(u => !u.gameId || u.gameId === globalOfferId).length;
    const currentPerm = permEntries.filter(u => !u.gameId || u.gameId === globalOfferId).length;
    const maxLimit = getRegistrationLimit(globalOfferId);

    if ((currentTemp + currentPerm) >= maxLimit) {
        Swal.fire('Limit Reached', `Sorry, the maximum registration limit of ${maxLimit} users for this offer has been reached!`, 'warning');
        return;
    }

    const alreadyJoined = tempEntries.find(u => (u.email === userEmail || u.mobile === userMobile || u.ipAddress === currentIp || (u.deviceName === deviceName && deviceName !== "Unknown" && deviceName !== "Other")) && u.gameId === globalOfferId) ||
        permEntries.find(u => (u.email === userEmail || u.mobile === userMobile || u.ipAddress === currentIp || (u.deviceName === deviceName && deviceName !== "Unknown" && deviceName !== "Other")) && u.gameId === globalOfferId);
    if (alreadyJoined) {
        Swal.fire('Already Registered', 'An entry with this Email, Mobile Number, or Device/IP already exists for this offer!', 'warning');
        return;
    }

    // Re-use master user ID if they exist to prevent duplicate clones in Offer Applicants
    const pastPermEntry = permEntries.find(u => u.email === userEmail && u.mobile === userMobile);
    const userId = pastPermEntry ? pastPermEntry.id : Date.now().toString();

    // Try to find past details from paymentHistory
    const pastEntry = paymentHistory.find(u => u.email === userEmail && u.mobile === userMobile);
    const userName = pastPermEntry ? pastPermEntry.name : (pastEntry ? pastEntry.name : "Returning User");

    const userDetails = {
        id: userId,
        date: new Date().toLocaleString(),
        name: userName,
        email: userEmail,
        mobile: userMobile,
        address: pastPermEntry ? pastPermEntry.address : "Address on file",
        photo: "",
        gameId: globalOfferId,
        ipAddress: currentIp,
        deviceName: deviceName,
        paymentStatus: 'Success'
    };

    const historyId = Date.now().toString() + "_H";
    const historyDetails = {
        id: historyId,
        userId: userId,
        date: userDetails.date,
        name: userDetails.name,
        email: userDetails.email,
        mobile: userDetails.mobile,
        promoTitle: promoTitle.replace(/<br>/g, ' '),
        promoPrice: promoPrice,
        gameId: globalOfferId,
        paymentStatus: 'Success'
    };

    try {
        Swal.fire({
            title: 'Processing...',
            text: 'Creating your entry for the new draw.',
            allowOutsideClick: false,
            didOpen: () => { Swal.showLoading(); }
        });

        if (pastPermEntry) {
            await db.ref('perm_entries/' + userId).remove();
        }
        await db.ref('perm_entries/' + userId).set(userDetails);
        await db.ref('payment_history/' + historyId).set(historyDetails);

        localStorage.setItem('currentUserId', userId);
        window.location.href = 'share.html';
    } catch (error) {
        console.error("Firebase Error:", error);
        Swal.fire('Database Error', "Could not create entry. " + error.message, 'error');
    }
}

// Join Specific Offer (From Profile Page)
async function joinSpecificOffer(offerId) {
    const userEmail = localStorage.getItem('currentUserEmail');
    const userMobile = localStorage.getItem('currentUserMobile');

    if (!userEmail || !userMobile) {
        Swal.fire('Error', 'Session expired. Please login again.', 'error');
        window.location.href = 'index.html';
        return;
    }

    const offer = availableOffers.find(o => o.id === offerId);
    if (!offer) {
        Swal.fire('Error', 'Offer not found.', 'error');
        return;
    }

    const currentTemp = tempEntries.filter(u => !u.gameId || u.gameId === offer.id).length;
    const currentPerm = permEntries.filter(u => !u.gameId || u.gameId === offer.id).length;
    const maxLimit = getRegistrationLimit(offer.id);

    if ((currentTemp + currentPerm) >= maxLimit) {
        Swal.fire('Limit Reached', `Sorry, the maximum registration limit of ${maxLimit} users for this offer has been reached!`, 'warning');
        return;
    }

    const alreadyJoined = tempEntries.find(u => (u.email === userEmail || u.mobile === userMobile || u.ipAddress === currentIp || (u.deviceName === deviceName && deviceName !== "Unknown" && deviceName !== "Other")) && u.gameId === offer.id) ||
        permEntries.find(u => (u.email === userEmail || u.mobile === userMobile || u.ipAddress === currentIp || (u.deviceName === deviceName && deviceName !== "Unknown" && deviceName !== "Other")) && u.gameId === offer.id);
    if (alreadyJoined) {
        Swal.fire('Already Registered', 'An entry with this Email, Mobile Number, or Device/IP already exists for this offer!', 'warning');
        return;
    }

    const pastPermEntry = permEntries.find(u => u.email === userEmail && u.mobile === userMobile);
    const userId = pastPermEntry ? pastPermEntry.id : Date.now().toString();

    const pastEntry = paymentHistory.find(u => u.email === userEmail && u.mobile === userMobile);
    const userName = pastPermEntry ? pastPermEntry.name : (pastEntry ? pastEntry.name : "Returning User");

    const userDetails = {
        id: userId,
        date: new Date().toLocaleString(),
        name: userName,
        email: userEmail,
        mobile: userMobile,
        address: pastPermEntry ? pastPermEntry.address : "Address on file",
        photo: "",
        gameId: offer.id,
        ipAddress: currentIp,
        deviceName: deviceName,
        paymentStatus: 'Success'
    };

    const historyId = Date.now().toString() + "_H";
    const historyDetails = {
        id: historyId,
        userId: userId,
        date: userDetails.date,
        name: userDetails.name,
        email: userDetails.email,
        mobile: userDetails.mobile,
        promoTitle: offer.promoTitle,
        promoPrice: offer.promoPrice,
        gameId: offer.id,
        paymentStatus: 'Success'
    };

    try {
        Swal.fire({
            title: 'Processing...',
            text: 'Creating your entry for this offer.',
            allowOutsideClick: false,
            didOpen: () => { Swal.showLoading(); }
        });

        if (pastPermEntry) {
            await db.ref('perm_entries/' + userId).remove();
        }
        await db.ref('perm_entries/' + userId).set(userDetails);
        await db.ref('payment_history/' + historyId).set(historyDetails);

        localStorage.setItem('currentUserId', userId);
        window.location.href = 'share.html';
    } catch (error) {
        console.error("Firebase Error:", error);
        Swal.fire('Database Error', "Could not create entry. " + error.message, 'error');
    }
}

// Admin Tab
function switchAdminTab(tabId, btnElement) {
    document.querySelectorAll('.sidebar-btn').forEach(btn => btn.classList.remove('active'));
    if (btnElement) btnElement.classList.add('active');

    document.querySelectorAll('.admin-pane').forEach(pane => pane.classList.remove('active'));

    const targetPane = document.getElementById(tabId);
    if (targetPane) targetPane.classList.add('active');

    if (tabId === 'settingsTab') {
        const gameIdInput = document.getElementById('offerGameIdInput');
        if (gameIdInput && !gameIdInput.value) {
            gameIdInput.value = 'GAME-' + Math.floor(100000 + Math.random() * 900000);
        }
    }

    localStorage.setItem('activeAdminTab', tabId);
}

// Removed saveAdminSettings as all settings are now per-offer

function publishNewOffer(event) {
    event.preventDefault();
    const gameId = document.getElementById('offerGameIdInput').value.trim();
    const title = document.getElementById('offerTitleInput').value;
    const desc = document.getElementById('offerDescInput').value;
    const imgUrl = document.getElementById('offerImageInput').value;
    const maxUsers = document.getElementById('offerLimitInput').value || 100;
    const price = 0;

    if (!gameId) {
        Swal.fire('Error', 'Please enter a Game ID / Offer ID.', 'error');
        return;
    }

    const offerId = gameId;

    // Save to offers history node
    db.ref('offers/' + offerId).set({
        id: offerId,
        promoTitle: title,
        promoDesc: desc,
        promoImage: imgUrl,
        promoPrice: parseInt(price, 10),
        maxUsers: parseInt(maxUsers, 10),
        datePublished: new Date().toLocaleString()
    });

    // Update active global offer
    db.ref('settings').update({
        offerId: offerId,
        promoTitle: title,
        promoDesc: desc,
        promoImage: imgUrl,
        promoPrice: parseInt(price, 10),
        regLimit: parseInt(maxUsers, 10),
        winnerDrawn: false,
        winnerId: ''
    });

    Swal.fire({
        title: 'New Offer Published!',
        text: "New Offer details have been saved and pushed live successfully!",
        icon: 'success'
    });
}

function renderAdminOfferHistory() {
    const tbody = document.getElementById('adminOfferHistoryBody');
    if (!tbody) return;

    if (availableOffers.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; padding: 20px;">No published offers found.</td></tr>`;
        return;
    }

    tbody.innerHTML = '';
    availableOffers.forEach(offer => {
        const tr = document.createElement('tr');
        tr.style.borderBottom = '1px solid #ddd';
        tr.innerHTML = `
            <td style="padding: 10px; font-weight: bold; color: var(--primary-color);">${offer.id}</td>
            <td style="padding: 10px;">${offer.datePublished || 'N/A'}</td>
            <td style="padding: 10px;">
                <div style="display: flex; align-items: center; gap: 10px;">
                    <img src="${offer.promoImage}" style="width: 40px; height: 40px; border-radius: 4px; object-fit: cover;">
                    <div>
                        <strong>${offer.promoTitle}</strong>
                        <div style="font-size: 12px; color: #666; max-width: 300px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${offer.promoDesc}</div>
                    </div>
                </div>
            </td>
            <td style="padding: 10px; font-weight: bold;">₹${offer.promoPrice}</td>
            <td style="padding: 10px; color: ${offer.winnerId ? '#28a745' : '#888'};">
                ${offer.winnerName ? `<strong>${maskData(offer.winnerName, 'name')}</strong><br><small>${'USR-' + offer.winnerId.slice(-6)}</small>` : 'Pending Draw'}
            </td>
            <td style="padding: 10px;">
                <button onclick="openEditOfferModal('${offer.id}')" style="padding: 4px 8px; margin-bottom: 4px; cursor: pointer; background: var(--primary-color); color: var(--text-color); border: none; border-radius: 4px; font-size: 12px; margin-right: 4px;">Edit</button>
                <button onclick="deleteOfferConfig('${offer.id}')" style="padding: 4px 8px; margin-bottom: 4px; cursor: pointer; background: #555; color: white; border: none; border-radius: 4px; font-size: 12px;">Delete</button>
            </td>
        `;
        tbody.appendChild(tr);
    });

    populateDrawGameSelect();
}

function populateDrawGameSelect() {
    const select = document.getElementById('drawGameSelect');
    if (!select) return;

    select.innerHTML = '';

    const uncompletedOffers = availableOffers.filter(offer => !offer.winnerId);

    if (uncompletedOffers.length === 0) {
        select.innerHTML = '<option value="">No pending games available</option>';
        return;
    }

    uncompletedOffers.forEach(offer => {
        const option = document.createElement('option');
        option.value = offer.id;
        option.text = `${offer.id} - ${offer.promoTitle}`;
        if (offer.id === globalOfferId) {
            option.selected = true;
            option.text += ' (Active)';
        }
        select.appendChild(option);
    });

    checkSelectedDrawState();
}

function checkSelectedDrawState() {
    const select = document.getElementById('drawGameSelect');
    const startBtn = document.getElementById('startDrawBtn');
    if (!select || !startBtn || !availableOffers) return;

    const selectedGameId = select.value;
    const offer = availableOffers.find(o => o.id === selectedGameId);

    if (offer && offer.winnerId) {
        startBtn.disabled = true;
        startBtn.innerText = "Draw Completed (Closed)";
        startBtn.style.background = "#888";
    } else {
        startBtn.disabled = false;
        startBtn.innerText = "Draw Winner";
        startBtn.style.background = "var(--primary-color)";
    }
}

function deleteOfferConfig(offerId) {
    Swal.fire({
        title: 'Delete Offer?',
        text: 'Are you sure you want to delete this offer from history?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        confirmButtonText: 'Yes, delete it!'
    }).then((result) => {
        if (result.isConfirmed) {
            db.ref('offers/' + offerId).remove();
            Swal.fire('Deleted!', 'Offer has been deleted.', 'success');
        }
    });
}

function openEditOfferModal(offerId) {
    const offer = availableOffers.find(o => o.id === offerId);
    if (!offer) return;

    document.getElementById('editOfferId').value = offer.id;
    document.getElementById('editOfferTitle').value = offer.promoTitle || '';
    document.getElementById('editOfferDesc').value = offer.promoDesc || '';
    document.getElementById('editOfferImage').value = offer.promoImage || '';
    const priceElem = document.getElementById('editOfferPrice');
    if (priceElem) priceElem.value = offer.promoPrice || '';

    document.getElementById('editOfferModal').classList.add('active');
}

function closeEditOfferModal() {
    document.getElementById('editOfferModal').classList.remove('active');
}

function updateOffer(event) {
    event.preventDefault();
    const id = document.getElementById('editOfferId').value;
    const title = document.getElementById('editOfferTitle').value;
    const desc = document.getElementById('editOfferDesc').value;
    const image = document.getElementById('editOfferImage').value;
    const priceElem = document.getElementById('editOfferPrice');
    const price = priceElem ? priceElem.value : 0;

    db.ref('offers/' + id).update({
        promoTitle: title,
        promoDesc: desc,
        promoImage: image,
        promoPrice: price
    }).then(() => {
        closeEditOfferModal();
        Swal.fire('Updated!', 'Offer details have been updated.', 'success');
    }).catch(err => {
        console.error(err);
        Swal.fire('Error', 'Failed to update offer.', 'error');
    });
}

// Admin Load Entries
function loadAdminEntries() {
    const tempBody = document.getElementById('tempEntriesBody');
    const permBody = document.getElementById('permEntriesBody');
    if (!tempBody || !permBody) return;

    const searchPermInput = document.getElementById('searchPermInput');
    const permQuery = searchPermInput ? searchPermInput.value.toLowerCase() : '';

    let filteredPermEntries = permEntries;
    if (permQuery) {
        filteredPermEntries = permEntries.filter(entry => {
            if (!entry) return false;
            const str = Object.values(entry).join(' ').toLowerCase();
            return str.includes(permQuery) || ('usr-' + (entry.id ? String(entry.id).slice(-6) : '')).toLowerCase().includes(permQuery);
        });
    }

    const renderTable = (tbody, data, isPerm) => {
        if (!isPerm) {
            const selectAll = document.getElementById('selectAllTemp');
            if (selectAll) selectAll.checked = false;
            updateBulkActions();
        } else {
            const selectAll = document.getElementById('selectAllPerm');
            if (selectAll) selectAll.checked = false;
            updateBulkActionsPerm();
        }

        if (data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="9" style="text-align: center;">No entries found.</td></tr>`;
            return;
        }

        tbody.innerHTML = '';
        data.forEach(entry => {
            if (!entry || typeof entry !== 'object' || Object.keys(entry).length === 0 || !entry.id) return;
            const shortId = 'USR-' + String(entry.id).slice(-6);
            const tr = document.createElement('tr');

            let checkboxHtml = !isPerm
                ? `<td style="text-align: center;"><input type="checkbox" class="temp-row-checkbox" value="${entry.id}" onchange="updateBulkActions()"></td>`
                : `<td style="text-align: center;"><input type="checkbox" class="perm-row-checkbox" value="${entry.id}" onchange="updateBulkActionsPerm()"></td>`;

            tr.innerHTML = `
                ${checkboxHtml}
                <td><strong>${shortId}</strong></td>
                <td>${entry.date}</td>
                <td>${entry.name}</td>
                <td>${entry.email}</td>
                <td>${entry.mobile}</td>
                <td style="font-size: 12px; line-height: 1.4;">
                    <strong>Loc:</strong> ${entry.pincode ? entry.pincode + ', ' + entry.district : (entry.address || 'N/A')}<br>
                    <strong>Dev/IP:</strong> ${entry.deviceName || 'N/A'} (${entry.ipAddress || 'N/A'})
                </td>
                <td>
                    <span class="status-badge ${entry.paymentStatus === 'Success' ? 'status-success' : 'status-pending'}">${entry.paymentStatus}</span>
                </td>
                <td>
                    ${isPerm ? `
                    <div class="action-dropdown">
                        <button class="action-btn">Actions ▼</button>
                        <div class="action-dropdown-content">
                            <a href="#" onclick="event.preventDefault(); revokeEntry('${entry.id}')">Revoke</a>
                            <a href="#" onclick="event.preventDefault(); editEntry('${entry.id}', true)">Edit</a>
                            <a href="#" onclick="event.preventDefault(); deleteEntry('${entry.id}', true)" style="color: var(--danger);">Delete</a>
                        </div>
                    </div>
                    ` : `
                    ${entry.paymentStatus === 'Pending Approval' ? `<button onclick="updatePaymentStatus('${entry.id}', 'Success')" style="padding: 4px 8px; margin-bottom: 4px; cursor: pointer; background: var(--success); color: white; border: none; border-radius: 4px; font-size: 12px; margin-right: 4px;">Approve</button>` : ''}
                    ${entry.paymentStatus === 'Pending Approval' ? `<button onclick="updatePaymentStatus('${entry.id}', 'Rejected')" style="padding: 4px 8px; margin-bottom: 4px; cursor: pointer; background: var(--danger); color: white; border: none; border-radius: 4px; font-size: 12px; margin-right: 4px;">Reject</button>` : ''}
                    <button onclick="editEntry('${entry.id}', false)" style="padding: 4px 8px; margin-bottom: 4px; cursor: pointer; background: var(--primary-color); color: var(--text-color); border: none; border-radius: 4px; font-size: 12px; margin-right: 4px;">Edit</button>
                    <button onclick="deleteEntry('${entry.id}', false)" style="padding: 4px 8px; margin-bottom: 4px; cursor: pointer; background: #555; color: white; border: none; border-radius: 4px; font-size: 12px;">Delete</button>
                    `}
                </td>
            `;
            tbody.appendChild(tr);
        });
    };

    renderTable(tempBody, tempEntries, false);
    renderTable(permBody, filteredPermEntries, true);

}

function renderHistoryTable() {
    const histBody = document.getElementById('historyEntriesBody');
    if (!histBody) return;

    const searchInput = document.getElementById('searchHistoryInput');
    const query = searchInput ? searchInput.value.toLowerCase() : '';

    let filtered = paymentHistory;
    if (query) {
        filtered = paymentHistory.filter(h => {
            const str = Object.values(h).join(' ').toLowerCase();
            return str.includes(query) || ('usr-' + (h.id ? String(h.id).slice(-6) : '')).toLowerCase().includes(query);
        });
    }

    if (!filtered || filtered.length === 0) {
        histBody.innerHTML = `<tr><td colspan="8" style="text-align: center;">No history found.</td></tr>`;
    } else {
        histBody.innerHTML = '';
        filtered.forEach(entry => {
            if (!entry || typeof entry !== 'object' || Object.keys(entry).length === 0 || !entry.id) return;
            const shortId = 'USR-' + String(entry.id).slice(-6);
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><strong>${shortId}</strong></td>
                <td>${entry.date || 'N/A'}</td>
                <td>${entry.name || 'N/A'}</td>
                <td>${entry.email || 'N/A'}</td>
                <td>${entry.mobile || 'N/A'}</td>
                <td style="font-size: 12px; line-height: 1.4;">
                    <strong>Loc:</strong> ${entry.pincode ? entry.pincode + ', ' + entry.district : (entry.address || 'N/A')}<br>
                    <strong>Dev/IP:</strong> ${entry.deviceName || 'N/A'} (${entry.ipAddress || 'N/A'})
                </td>

                <td>
                    <span class="status-badge ${entry.paymentStatus === 'Success' ? 'status-success' : (entry.paymentStatus === 'Rejected' ? 'status-rejected' : 'status-pending')}">${entry.paymentStatus || 'Pending'}</span>
                </td>
                <td>
                    <button onclick="editHistoryEntry('${entry.id}')" style="padding: 4px 8px; margin-bottom: 4px; cursor: pointer; background: var(--primary-color); color: var(--text-color); border: none; border-radius: 4px; font-size: 12px; margin-right: 4px;">Edit</button>
                    <button onclick="deleteHistoryEntry('${entry.id}')" style="padding: 4px 8px; margin-bottom: 4px; cursor: pointer; background: #555; color: white; border: none; border-radius: 4px; font-size: 12px;">Delete</button>
                </td>
            `;
            histBody.appendChild(tr);
        });
    }
}

function clearEntries() {
    Swal.fire({
        title: 'Start New Offer?',
        text: `This will clear pending applicants for the current game (${globalOfferId || 'Unknown'}) and reset the draw winner. Permanent successful entries will be kept safely. Are you sure?`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: 'Yes, start new offer!'
    }).then(async (result) => {
        if (result.isConfirmed) {
            const promises = tempEntries
                .filter(u => u.gameId === globalOfferId)
                .map(u => db.ref('temp_entries/' + u.id).remove());

            await Promise.all(promises);

            db.ref('settings').update({
                winnerDrawn: false,
                winnerId: '',
                drawInProgress: false
            });
            Swal.fire('Ready!', `Temporary applicants for ${globalOfferId || 'the current offer'} cleared and winner reset.`, 'success');
        }
    });
}

// --- Temporary Bulk Actions ---
function toggleSelectAllTemp(source) {
    const checkboxes = document.querySelectorAll('.temp-row-checkbox');
    checkboxes.forEach(cb => cb.checked = source.checked);
    updateBulkActions();
}

function updateBulkActions() {
    const checkboxes = document.querySelectorAll('.temp-row-checkbox:checked');
    const bulkActions = document.getElementById('bulkActions');
    const countSpan = document.getElementById('selectedCount');

    if (bulkActions && countSpan) {
        if (checkboxes.length > 0) {
            bulkActions.style.display = 'flex';
            countSpan.innerText = checkboxes.length;
        } else {
            bulkActions.style.display = 'none';
        }
    }
}

async function bulkApprove() {
    const checkboxes = document.querySelectorAll('.temp-row-checkbox:checked');
    if (checkboxes.length === 0) return;

    const result = await Swal.fire({
        title: 'Approve Entries?',
        text: `Are you sure you want to approve ${checkboxes.length} entries?`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Yes, approve them!'
    });

    if (result.isConfirmed) {
        const promises = Array.from(checkboxes).map(cb => updatePaymentStatus(cb.value, 'Success'));
        await Promise.all(promises);
        Swal.fire('Approved!', 'The entries have been moved to permanent.', 'success');
    }
}

async function bulkReject() {
    const checkboxes = document.querySelectorAll('.temp-row-checkbox:checked');
    if (checkboxes.length === 0) return;

    const result = await Swal.fire({
        title: 'Reject Entries?',
        text: `Are you sure you want to reject ${checkboxes.length} entries?`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Yes, reject them!'
    });

    if (result.isConfirmed) {
        const promises = Array.from(checkboxes).map(cb => updatePaymentStatus(cb.value, 'Rejected'));
        await Promise.all(promises);
        Swal.fire('Rejected!', 'The entries have been marked as rejected.', 'success');
    }
}

async function bulkDelete() {
    const checkboxes = document.querySelectorAll('.temp-row-checkbox:checked');
    if (checkboxes.length === 0) return;

    const result = await Swal.fire({
        title: 'Delete Entries?',
        text: `Are you sure you want to completely delete ${checkboxes.length} entries?`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        confirmButtonText: 'Yes, delete them!'
    });

    if (result.isConfirmed) {
        const promises = Array.from(checkboxes).map(cb => db.ref('temp_entries/' + cb.value).remove());
        await Promise.all(promises);
        Swal.fire('Deleted!', 'The entries have been deleted.', 'success');
    }
}

// --- Permanent Bulk Actions ---
function toggleSelectAllPerm(source) {
    const checkboxes = document.querySelectorAll('.perm-row-checkbox');
    checkboxes.forEach(cb => cb.checked = source.checked);
    updateBulkActionsPerm();
}

function updateBulkActionsPerm() {
    const checkboxes = document.querySelectorAll('.perm-row-checkbox:checked');
    const bulkActions = document.getElementById('bulkActionsPerm');
    const countSpan = document.getElementById('selectedCountPerm');

    if (bulkActions && countSpan) {
        if (checkboxes.length > 0) {
            bulkActions.style.display = 'flex';
            countSpan.innerText = checkboxes.length;
        } else {
            bulkActions.style.display = 'none';
        }
    }
}

async function bulkRevokePerm() {
    const checkboxes = document.querySelectorAll('.perm-row-checkbox:checked');
    if (checkboxes.length === 0) return;

    const result = await Swal.fire({
        title: 'Revoke Entries?',
        text: `Are you sure you want to revoke ${checkboxes.length} permanent entries back to pending?`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Yes, revoke them!'
    });

    if (result.isConfirmed) {
        const promises = Array.from(checkboxes).map(cb => updatePaymentStatus(cb.value, 'Pending', true));
        await Promise.all(promises);
        Swal.fire('Revoked!', 'The entries have been moved back to temporary.', 'success');
    }
}

async function bulkDeletePerm() {
    const checkboxes = document.querySelectorAll('.perm-row-checkbox:checked');
    if (checkboxes.length === 0) return;

    const result = await Swal.fire({
        title: 'Delete Permanent Entries?',
        text: `Are you sure you want to completely delete ${checkboxes.length} permanent entries?`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        confirmButtonText: 'Yes, delete them!'
    });

    if (result.isConfirmed) {
        const promises = Array.from(checkboxes).map(cb => db.ref('perm_entries/' + cb.value).remove());
        await Promise.all(promises);
        Swal.fire('Deleted!', 'The permanent entries have been deleted.', 'success');
    }
}
// --------------------

async function updatePaymentStatus(id, status, isFromPerm = false) {
    if (status === 'Success' && !isFromPerm) {
        const user = tempEntries.find(u => u.id === id);
        if (user) {
            user.paymentStatus = 'Success';
            await db.ref('perm_entries/' + id).set(user);
            await db.ref('temp_entries/' + id).remove();
        }
    } else if (status === 'Pending' && isFromPerm) {
        const user = permEntries.find(u => u.id === id);
        if (user) {
            user.paymentStatus = 'Pending Approval';
            await db.ref('temp_entries/' + id).set(user);
            await db.ref('perm_entries/' + id).remove();
        }
    } else {
        await db.ref('temp_entries/' + id + '/paymentStatus').set(status);
    }

    const histStatus = status === 'Pending' ? 'Pending Approval' : status;
    const userObj = tempEntries.find(u => u.id === id) || permEntries.find(u => u.id === id);
    if (userObj && userObj.gameId) {
        const hRecords = paymentHistory.filter(h => (h.userId === id || h.id === id) && h.gameId === userObj.gameId);
        if (hRecords.length > 0) {
            const latestHist = hRecords[hRecords.length - 1];
            await db.ref('payment_history/' + latestHist.id + '/paymentStatus').set(histStatus);
        } else {
            await db.ref('payment_history/' + id + '/paymentStatus').set(histStatus);
        }
    } else {
        await db.ref('payment_history/' + id + '/paymentStatus').set(histStatus);
    }
}

function initPaymentPage() {
    const confirmBtn = document.getElementById('confirmPaymentBtn');
    if (confirmBtn) {
        confirmBtn.addEventListener('click', function () {
            const modal = document.getElementById('paymentProcessingModal');
            modal.classList.add('active');

            setTimeout(() => {
                const userId = localStorage.getItem('currentUserId');
                if (userId) {
                    db.ref('temp_entries/' + userId + '/paymentStatus').set('Pending Approval');
                }
                window.location.href = 'share.html';
            }, 2000);
        });
    }
}

function cancelPayment() {
    const userId = localStorage.getItem('currentUserId');
    if (!userId) {
        window.location.href = 'index.html';
        return;
    }

    Swal.fire({
        title: 'Cancel Registration?',
        text: 'Are you sure you want to cancel? Your entry will be deleted.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        confirmButtonText: 'Yes, cancel it'
    }).then(async (result) => {
        if (result.isConfirmed) {
            await db.ref('temp_entries/' + userId).remove();

            const pendingHist = paymentHistory.find(h => (h.userId === userId || h.id === userId) && h.paymentStatus === 'Pending');
            if (pendingHist) {
                await db.ref('payment_history/' + pendingHist.id).remove();
            } else {
                await db.ref('payment_history/' + userId).remove();
            }

            localStorage.removeItem('currentUserId');
            window.location.href = 'profile.html';
        }
    });
}

function deleteEntry(id, isPerm) {
    Swal.fire({
        title: 'Delete Entry?',
        text: 'Are you sure you want to delete this entry?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        confirmButtonText: 'Yes, delete it!'
    }).then((result) => {
        if (result.isConfirmed) {
            const path = isPerm ? 'perm_entries/' : 'temp_entries/';
            db.ref(path + id).remove();
            Swal.fire('Deleted!', 'The entry has been deleted.', 'success');
        }
    });
}

function revokeEntry(id) {
    Swal.fire({
        title: 'Revoke Entry?',
        text: 'Are you sure you want to revoke this permanent entry back to pending?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ff9800',
        confirmButtonText: 'Yes, revoke it!'
    }).then((result) => {
        if (result.isConfirmed) {
            updatePaymentStatus(id, 'Pending', true);
            Swal.fire('Revoked!', 'The entry has been moved back to temporary.', 'success');
        }
    });
}

function deleteHistoryEntry(id) {
    Swal.fire({
        title: 'Delete History Record?',
        text: 'Are you sure you want to completely delete this record from the master history? This cannot be undone.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        confirmButtonText: 'Yes, delete it!'
    }).then((result) => {
        if (result.isConfirmed) {
            db.ref('payment_history/' + id).remove();
            Swal.fire('Deleted!', 'The history record has been deleted.', 'success');
        }
    });
}

function editEntry(id, isPerm) {
    let user = isPerm ? permEntries.find(u => u.id === id) : tempEntries.find(u => u.id === id);
    if (user) {
        document.getElementById('editId').value = user.id;
        document.getElementById('editName').value = user.name;
        document.getElementById('editEmail').value = user.email;
        document.getElementById('editMobile').value = user.mobile;
        document.getElementById('editAddress').value = user.address;

        // Add a hidden field or dataset to know which path to update
        document.getElementById('editModal').dataset.source = isPerm ? 'perm' : 'temp';
        document.getElementById('editModal').classList.add('active');
    }
}

function editHistoryEntry(id) {
    let user = paymentHistory.find(u => u.id === id);
    if (user) {
        document.getElementById('editId').value = user.id;
        document.getElementById('editName').value = user.name || '';
        document.getElementById('editEmail').value = user.email || '';
        document.getElementById('editMobile').value = user.mobile || '';
        document.getElementById('editAddress').value = user.address || '';

        document.getElementById('editModal').dataset.source = 'hist';
        document.getElementById('editModal').classList.add('active');
    }
}

function updateEntry(e) {
    e.preventDefault();
    const id = document.getElementById('editId').value;
    const source = document.getElementById('editModal').dataset.source;

    const updates = {
        name: document.getElementById('editName').value,
        email: document.getElementById('editEmail').value,
        mobile: document.getElementById('editMobile').value,
        address: document.getElementById('editAddress').value
    };

    let path = '';
    if (source === 'hist') path = 'payment_history/';
    else if (source === 'perm') path = 'perm_entries/';
    else path = 'temp_entries/';

    db.ref(path + id).update(updates);
    Swal.fire('Saved', 'Entry details have been updated.', 'success');
    closeEditModal();

    // Refresh search results if on search tab
    if (document.getElementById('userSearchTab') && document.getElementById('userSearchTab').classList.contains('active')) {
        setTimeout(searchUserDetails, 500);
    }
}

function closeEditModal() {
    document.getElementById('editModal').classList.remove('active');
}

// Draw Logic
function maskData(str, type) {
    if (!str) return '';
    if (type === 'name') return str;
    if (type === 'mobile') {
        if (str.length < 4) return str;
        return str.substring(0, 2) + '*'.repeat(str.length - 4) + str.substring(str.length - 2);
    }
    if (type === 'address') {
        return str.substring(0, 4) + '*** Masked ***';
    }
    return str;
}

function startDraw() {
    const drawGameSelect = document.getElementById('drawGameSelect');
    const selectedGameId = drawGameSelect ? drawGameSelect.value : globalOfferId;

    if (!selectedGameId) {
        Swal.fire('Error', 'Please select a Game ID to draw a winner.', 'error');
        return;
    }

    const selectedOffer = availableOffers.find(o => o.id === selectedGameId);
    if (selectedOffer && selectedOffer.winnerId) {
        Swal.fire('Error', 'A winner has already been drawn for this Game ID. The draw is closed.', 'error');
        return;
    }

    let currentGameEntries = permEntries.filter(u => u.gameId === selectedGameId);

    // Fallback: If no users are found with this specific Game ID, fallback to legacy users who registered before Game IDs were tracked.
    if (currentGameEntries.length === 0) {
        currentGameEntries = permEntries.filter(u => !u.gameId);
    }

    if (currentGameEntries.length === 0) {
        Swal.fire('Error', `No Permanent (Paid) entries found for the selected Game ID (${selectedGameId})!`, 'error');
        return;
    }

    const display = document.getElementById('slotDisplay');
    const btn = document.getElementById('startDrawBtn');
    const card = document.getElementById('winnerCard');

    btn.disabled = true;
    card.style.display = 'none';
    display.classList.add('flashing');
    display.style.color = '#000';

    if (selectedGameId === globalOfferId) {
        db.ref('settings').update({ drawInProgress: true });
    }

    let iterations = 0;
    const maxIterations = 30;
    const interval = setInterval(() => {
        const randomId = Math.floor(100000 + Math.random() * 900000);
        display.innerText = 'USR-' + randomId;
        iterations++;

        if (iterations >= maxIterations) {
            clearInterval(interval);
            display.classList.remove('flashing');

            const winner = currentGameEntries[Math.floor(Math.random() * currentGameEntries.length)];

            if (selectedGameId === globalOfferId) {
                db.ref('settings').update({
                    winnerDrawn: true,
                    winnerId: winner.id,
                    drawInProgress: false
                });
            }

            // Save winner history to the selected offer
            db.ref('offers/' + selectedGameId).update({
                winnerId: winner.id,
                winnerName: winner.name,
                dateDrawn: new Date().toLocaleString()
            }).then(() => {
                if (selectedGameId !== globalOfferId) {
                    Swal.fire('Winner Drawn!', `Winner successfully drawn for ${selectedGameId}.`, 'success');

                    // Manually show the result card since checkDrawState relies on global settings
                    const shortId = 'USR-' + winner.id.slice(-6);
                    display.innerText = shortId;
                    display.style.color = 'var(--primary-color)';
                    document.getElementById('winId').innerText = shortId;
                    document.getElementById('winGameId').innerText = selectedGameId;
                    document.getElementById('winName').innerText = maskData(winner.name, 'name');
                    document.getElementById('winMobile').innerText = maskData(winner.mobile, 'mobile');
                    document.getElementById('winAddress').innerText = maskData(winner.address, 'address');
                    card.style.display = 'block';
                    btn.disabled = false;
                    btn.innerText = "Draw Another Winner";
                    btn.style.background = "var(--primary-color)";
                }
            });
        }
    }, 100);
}

function checkDrawState() {
    if (!document.getElementById('startDrawBtn')) return;

    const startBtn = document.getElementById('startDrawBtn');
    const resetBtn = document.getElementById('resetDrawBtn');
    const card = document.getElementById('winnerCard');
    const display = document.getElementById('slotDisplay');

    if (drawInProgress) {
        startBtn.disabled = true;
        startBtn.innerText = "Drawing...";
        startBtn.style.background = "#888";
        resetBtn.style.display = "none";
        card.style.display = 'none';
        // Do not touch display.innerText or color, as the interval handles it
    } else if (winnerDrawn) {
        startBtn.disabled = true;
        startBtn.innerText = "Winner Announced";
        startBtn.style.background = "#888";
        resetBtn.style.display = "inline-block";

        let winner = permEntries.find(u => u.id === winnerId);
        if (winner) {
            const shortId = 'USR-' + winner.id.slice(-6);
            display.innerText = shortId;
            display.style.color = 'var(--primary-color)';

            document.getElementById('winId').innerText = shortId;

            db.ref('settings/offerId').once('value').then(snap => {
                const currentOfferId = snap.val();
                document.getElementById('winGameId').innerText = currentOfferId || 'N/A';
            });

            document.getElementById('winName').innerText = maskData(winner.name, 'name');
            document.getElementById('winMobile').innerText = maskData(winner.mobile, 'mobile');
            document.getElementById('winAddress').innerText = maskData(winner.address, 'address');
            card.style.display = 'block';
        }
    } else {
        startBtn.disabled = false;
        startBtn.innerText = "Draw Winner";
        startBtn.style.background = "var(--primary-color)";
        resetBtn.style.display = "none";
        card.style.display = 'none';
        display.innerText = 'USR-000000';
        display.style.color = '#000';
        display.classList.remove('flashing');
    }
}

function resetDraw() {
    const modal = document.getElementById('resetDrawModal');
    if (modal) modal.classList.add('active');
}

function closeResetDrawModal() {
    const modal = document.getElementById('resetDrawModal');
    if (modal) modal.classList.remove('active');
}

function confirmResetDraw() {
    db.ref('settings').update({
        winnerDrawn: false,
        winnerId: ''
    });
    closeResetDrawModal();
}

// Admin Auth
function checkAdminAuth() {
    const loginWrapper = document.getElementById('adminLoginWrapper');
    const dashboardWrapper = document.getElementById('adminDashboardWrapper');

    if (loginWrapper && dashboardWrapper) {
        if (localStorage.getItem('isAdmin') === 'true') {
            loginWrapper.style.display = 'none';
            dashboardWrapper.style.display = 'flex';
        } else {
            loginWrapper.style.display = 'flex';
            dashboardWrapper.style.display = 'none';
        }
    } else {
        if (localStorage.getItem('isAdmin') !== 'true') {
            window.location.href = 'index.html';
        }
    }
}

function adminLogout() {
    localStorage.removeItem('isAdmin');
    checkAdminAuth();
}

document.addEventListener('DOMContentLoaded', () => {
    const adminLoginForm = document.getElementById('adminLoginForm');
    if (adminLoginForm) {
        adminLoginForm.addEventListener('submit', function (e) {
            e.preventDefault();
            const user = document.getElementById('adminUsername').value;
            const pass = document.getElementById('adminPassword').value;

            if (btoa(user) === adminUsername && btoa(pass) === adminPassword) {
                localStorage.setItem('isAdmin', 'true');
                document.getElementById('loginError').style.display = 'none';
                checkAdminAuth();
            } else {
                document.getElementById('loginError').style.display = 'block';
            }
        });
    }
});

function openPasswordModal() {
    document.getElementById('passwordModal').classList.add('active');
    document.getElementById('currentPassword').value = '';
    document.getElementById('newUsername').value = '';
    document.getElementById('newPassword').value = '';
    document.getElementById('passError').style.display = 'none';
}

function closePasswordModal() {
    document.getElementById('passwordModal').classList.remove('active');
}

function changeAdminCredentials(e) {
    e.preventDefault();
    const current = document.getElementById('currentPassword').value;
    const newPass = document.getElementById('newPassword').value;
    const newUser = document.getElementById('newUsername').value;

    if (btoa(current) === adminPassword) {
        db.ref('settings').update({
            adminPassword: btoa(newPass),
            adminUsername: btoa(newUser)
        });
        Swal.fire('Success', 'Credentials updated successfully!', 'success');
        closePasswordModal();
    } else {
        document.getElementById('passError').style.display = 'block';
    }
}

// User Search functionality for Admin Panel
function searchUserDetails() {
    const input = document.getElementById('adminUserIdSearch').value.trim();
    if (!input) return;

    let query = input.toUpperCase().replace('USR-', '');
    const resultContainer = document.getElementById('searchUserResult');

    // Search across all data sources
    let foundTemp = tempEntries.find(u => u.id && (u.id.endsWith(query) || u.id === query));
    let foundPerm = permEntries.find(u => u.id && (u.id.endsWith(query) || u.id === query));
    let foundHist = paymentHistory.filter(u => u.id && (u.id.endsWith(query) || u.id === query));

    let html = '';

    if (!foundTemp && !foundPerm && (!foundHist || foundHist.length === 0)) {
        html = '<p style="color: var(--danger); font-weight: bold;">No user found with that ID.</p>';
    } else {
        html += `<h3 style="color: var(--primary-color); margin-bottom: 15px;">Search Results for ${input}</h3>`;

        // Active Entry Info
        if (foundTemp || foundPerm) {
            let user = foundTemp || foundPerm;
            let statusBadge = foundPerm ? `<span class="status-badge status-success">Success (Permanent)</span>` : `<span class="status-badge ${user.paymentStatus === 'Pending Approval' ? 'status-pending' : (user.paymentStatus === 'Success' ? 'status-success' : 'status-rejected')}">${user.paymentStatus} (Temporary)</span>`;

            html += `
                <div style="background: white; padding: 15px; border-radius: 8px; border: 1px solid #eee; margin-bottom: 15px; position: relative;">
                    <div style="position: absolute; top: 15px; right: 15px;">
                        <button onclick="editEntry('${user.id}', ${!!foundPerm})" class="btn" style="width: auto; padding: 6px 12px; font-size: 12px;">Edit Details</button>
                    </div>
                    <h4 style="margin-bottom: 10px; color: #333;">Current Active Offer Entry</h4>
                    <p style="margin-bottom: 5px;"><strong>ID:</strong> USR-${user.id.slice(-6)}</p>
                    <p style="margin-bottom: 5px;"><strong>Name:</strong> ${user.name}</p>
                    <p style="margin-bottom: 5px;"><strong>Email:</strong> ${user.email}</p>
                    <p style="margin-bottom: 5px;"><strong>Mobile:</strong> ${user.mobile}</p>
                    <p style="margin-bottom: 5px;"><strong>Loc:</strong> ${user.pincode ? user.pincode + ' (' + user.district + ')' : user.address}</p>
                    <p style="margin-bottom: 5px;"><strong>Dev/IP:</strong> ${user.deviceName || 'N/A'} - ${user.ipAddress || 'N/A'}</p>
                    <p style="margin-bottom: 5px;"><strong>Date:</strong> ${user.date}</p>
                    <p style="margin-top: 10px;"><strong>Status:</strong> ${statusBadge}</p>
                </div>
            `;
        }

        // History Info
        if (foundHist && foundHist.length > 0) {
            html += `<div style="background: white; padding: 15px; border-radius: 8px; border: 1px solid #eee;">
                     <h4 style="margin-bottom: 10px; color: #333;">Full Payment History</h4>
                     <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                        <thead>
                            <tr style="background: #f4f4f4;">
                                <th style="padding: 8px; border-bottom: 2px solid #ddd; text-align: left;">Date</th>
                                <th style="padding: 8px; border-bottom: 2px solid #ddd; text-align: left;">Offer</th>
                                <th style="padding: 8px; border-bottom: 2px solid #ddd; text-align: left;">Status</th>
                            </tr>
                        </thead>
                        <tbody>`;
            foundHist.forEach(h => {
                let badgeClass = h.paymentStatus === 'Success' ? 'status-success' : (h.paymentStatus === 'Rejected' ? 'status-rejected' : 'status-pending');
                html += `<tr>
                            <td style="padding: 8px; border-bottom: 1px solid #eee;">${h.date}</td>
                            <td style="padding: 8px; border-bottom: 1px solid #eee;">${h.promoTitle}</td>
                            <td style="padding: 8px; border-bottom: 1px solid #eee;"><span class="status-badge ${badgeClass}" style="font-size: 11px; padding: 2px 5px;">${h.paymentStatus}</span></td>
                         </tr>`;
            });
            html += `</tbody></table></div>`;
        }
    }

    resultContainer.innerHTML = html;
    resultContainer.style.display = 'block';
}

// --- Excel Export / Import ---
function exportPermEntriesToExcel() {
    if (typeof XLSX === 'undefined') {
        Swal.fire('Error', 'Excel library not loaded. Please try again.', 'error');
        return;
    }

    if (permEntries.length === 0) {
        Swal.fire('Empty', 'There are no permanent entries to export.', 'info');
        return;
    }

    const exportData = permEntries.map(entry => ({
        "ID": entry.id,
        "Short ID": 'USR-' + entry.id.slice(-6),
        "Date": entry.date,
        "Name": entry.name,
        "Email": entry.email,
        "Mobile": entry.mobile,
        "Address": entry.address,
        "Payment Status": entry.paymentStatus
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Permanent Entries");

    // Save file
    XLSX.writeFile(workbook, "Permanent_Entries_Export.xlsx");
}

function importPermEntriesFromExcel(event) {
    if (typeof XLSX === 'undefined') {
        Swal.fire('Error', 'Excel library not loaded. Please try again.', 'error');
        return;
    }

    const file = event.target.files[0];
    if (!file) return;

    Swal.fire({
        title: 'Importing Data...',
        text: 'Please wait while entries are being uploaded to the database.',
        allowOutsideClick: false,
        didOpen: () => {
            Swal.showLoading();
        }
    });

    const reader = new FileReader();
    reader.onload = function (e) {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });

        // Assume first sheet
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        const jsonData = XLSX.utils.sheet_to_json(worksheet);

        if (jsonData.length === 0) {
            Swal.fire('Empty', 'No data found in the uploaded Excel file.', 'warning');
            document.getElementById('excelFileInput').value = '';
            return;
        }

        let importedCount = 0;
        let promises = [];

        jsonData.forEach(row => {
            const id = row["ID"] ? String(row["ID"]) : Date.now().toString() + Math.floor(Math.random() * 1000);

            const newEntry = {
                id: id,
                date: row["Date"] || new Date().toLocaleString(),
                name: row["Name"] || "Unknown",
                email: row["Email"] || "",
                mobile: row["Mobile"] || "",
                address: row["Address"] || "",
                paymentStatus: row["Payment Status"] || "Success"
            };

            promises.push(db.ref('perm_entries/' + id).set(newEntry));
            importedCount++;
        });

        Promise.all(promises).then(() => {
            Swal.fire('Success', `Successfully imported ${importedCount} permanent entries!`, 'success');
            document.getElementById('excelFileInput').value = '';
        }).catch(err => {
            Swal.fire('Error', 'Failed to import some entries. Make sure your database allows write access.', 'error');
            console.error("Import Error:", err);
            document.getElementById('excelFileInput').value = '';
        });
    };
    reader.readAsArrayBuffer(file);
}

// Offer Applicants Renderer
function renderOfferApplicants() {
    const container = document.getElementById('applicantsList');
    const badge = document.getElementById('applicantCountBadge');
    if (!container) return;



    // Combine temp + perm entries
    let allApplicants = [];
    tempEntries.forEach(e => {
        if (e && e.id) allApplicants.push({ ...e, source: 'temp' });
    });
    permEntries.forEach(e => {
        if (e && e.id) allApplicants.push({ ...e, source: 'perm' });
    });

    // Search filter
    const searchInput = document.getElementById('searchApplicantInput');
    const query = searchInput ? searchInput.value.toLowerCase() : '';
    if (query) {
        allApplicants = allApplicants.filter(a => {
            const name = a.name || '';
            const email = a.email || '';
            const mobile = a.mobile || '';
            const idStr = a.id ? String(a.id) : '';
            const str = (name + ' ' + email + ' ' + mobile + ' ' + idStr).toLowerCase();
            return str.includes(query) || ('usr-' + idStr.slice(-6)).toLowerCase().includes(query);
        });
    }

    if (badge) badge.innerText = allApplicants.length + ' Total';

    if (allApplicants.length === 0) {
        container.innerHTML = '<p style="grid-column: 1 / -1; text-align: center; color: #888; padding: 40px;">No applicants found.</p>';
        return;
    }

    let html = '';
    allApplicants.forEach(user => {
        if (!user || typeof user !== 'object' || Object.keys(user).length === 0 || !user.id) return;
        const shortId = 'USR-' + String(user.id).slice(-6);
        const statusColor = user.paymentStatus === 'Success' ? 'var(--success)' : (user.paymentStatus === 'Rejected' ? 'var(--danger)' : '#b06000');
        const statusBg = user.paymentStatus === 'Success' ? '#e6f4ea' : (user.paymentStatus === 'Rejected' ? '#fde8e8' : '#fef7e0');
        const sourceLabel = user.source === 'perm' ? '✅ Approved' : '⏳ Pending';

        html += `
            <div style="background: #fff; border: 1px solid #e8e8e8; border-radius: 10px; padding: 15px 20px; transition: all 0.3s; box-shadow: 0 2px 8px rgba(0,0,0,0.04); display: flex; align-items: center; justify-content: space-between; gap: 20px;" onmouseover="this.style.boxShadow='0 8px 25px rgba(0,0,0,0.1)'" onmouseout="this.style.boxShadow='0 2px 8px rgba(0,0,0,0.04)'">
                <div style="display: flex; align-items: center; gap: 14px; flex: 1;">
                    <input type="checkbox" class="applicant-checkbox" value="${user.id}" data-source="${user.source}" onchange="updateBulkActionsApplicants()" style="width: 18px; height: 18px; cursor: pointer; margin-right: 10px;">
                    <div>
                        <p style="font-weight: 700; font-size: 15px; margin: 0; display: flex; align-items: center; flex-wrap: wrap;">${user.name} <span style="font-size: 12px; color: #888; font-weight: normal; margin-left: 8px;">${shortId}</span></p>
                        <p style="font-size: 13px; color: #555; margin: 4px 0 0;">📧 ${user.email} &nbsp;&nbsp;|&nbsp;&nbsp; 📱 ${user.mobile}</p>
                        <p style="font-size: 12px; color: #777; margin: 4px 0 0;">📍 ${user.pincode ? user.pincode + ' (' + user.district + ')' : (user.address || 'N/A')} &nbsp;|&nbsp; 💻 ${user.deviceName || 'N/A'} (${user.ipAddress || 'N/A'})</p>
                    </div>
                </div>
                
                <div style="display: flex; align-items: center; gap: 20px; flex-shrink: 0;">
                    <div style="text-align: right; font-size: 12px; color: #888;">
                        <p style="margin: 0; margin-bottom: 6px;">📅 ${user.date}</p>
                        <span style="font-size: 11px; padding: 4px 10px; border-radius: 12px; background: ${statusBg}; color: ${statusColor}; font-weight: 600;">${sourceLabel} • ${user.paymentStatus}</span>
                    </div>
                    
                    <div class="action-dropdown">
                        <button class="action-btn" style="font-size: 13px; padding: 8px 14px;">Actions ▼</button>
                        <div class="action-dropdown-content">
                            ${user.source === 'perm' ? `<a href="#" onclick="event.preventDefault(); revokeEntry('${user.id}')">Revoke (Reset)</a>` : ''}
                            <a href="#" onclick="event.preventDefault(); editEntry('${user.id}', ${user.source === 'perm'})">Edit</a>
                            <a href="#" onclick="event.preventDefault(); deleteEntry('${user.id}', ${user.source === 'perm'})" style="color: var(--danger);">Delete</a>
                        </div>
                    </div>
                </div>
            </div>
        `;
    });

    container.innerHTML = html;

    // Reset select all checkbox
    const selectAll = document.getElementById('selectAllApplicants');
    if (selectAll) selectAll.checked = false;
    updateBulkActionsApplicants();
}

// Bulk Actions for Applicants
function toggleSelectAllApplicants(checkbox) {
    const checkboxes = document.querySelectorAll('.applicant-checkbox');
    checkboxes.forEach(cb => cb.checked = checkbox.checked);
    updateBulkActionsApplicants();
}

function updateBulkActionsApplicants() {
    const checkboxes = document.querySelectorAll('.applicant-checkbox:checked');
    const bulkDiv = document.getElementById('bulkActionsApplicants');
    const countSpan = document.getElementById('selectedCountApplicants');

    if (checkboxes.length > 0) {
        bulkDiv.style.display = 'flex';
        countSpan.innerText = checkboxes.length;
    } else {
        bulkDiv.style.display = 'none';
        countSpan.innerText = '0';
    }
}

function getSelectedApplicants() {
    const checkboxes = document.querySelectorAll('.applicant-checkbox:checked');
    return Array.from(checkboxes).map(cb => ({
        id: cb.value,
        source: cb.getAttribute('data-source')
    }));
}

function bulkApproveApplicants() {
    const selected = getSelectedApplicants();
    if (selected.length === 0) return;

    Swal.fire({
        title: 'Approve Selected?',
        text: `You are about to approve ${selected.length} applicant(s).`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#28a745',
        confirmButtonText: 'Yes, approve!'
    }).then((result) => {
        if (result.isConfirmed) {
            Promise.all(selected.map(item => {
                if (item.source === 'temp') return updatePaymentStatus(item.id, 'Success', true);
                return Promise.resolve();
            })).then(() => {
                Swal.fire('Approved!', `${selected.length} applicant(s) approved.`, 'success');
            });
        }
    });
}

function bulkRejectApplicants() {
    const selected = getSelectedApplicants();
    if (selected.length === 0) return;

    Swal.fire({
        title: 'Reject Selected?',
        text: `You are about to reject ${selected.length} applicant(s).`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        confirmButtonText: 'Yes, reject!'
    }).then((result) => {
        if (result.isConfirmed) {
            Promise.all(selected.map(item => {
                if (item.source === 'temp') return updatePaymentStatus(item.id, 'Rejected', true);
                return Promise.resolve();
            })).then(() => {
                Swal.fire('Rejected!', `${selected.length} applicant(s) rejected.`, 'success');
            });
        }
    });
}

function bulkRevokeApplicants() {
    const selected = getSelectedApplicants();
    if (selected.length === 0) return;

    Swal.fire({
        title: 'Revoke Selected?',
        text: `You are about to revert ${selected.length} applicant(s) to pending.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#f39c12',
        confirmButtonText: 'Yes, revoke!'
    }).then((result) => {
        if (result.isConfirmed) {
            Promise.all(selected.map(item => {
                if (item.source === 'perm') {
                    return updatePaymentStatus(item.id, 'Pending', true);
                }
                return Promise.resolve();
            })).then(() => {
                Swal.fire('Revoked!', `${selected.length} applicant(s) reverted to pending.`, 'success');
            });
        }
    });
}

function bulkDeleteApplicants() {
    const selected = getSelectedApplicants();
    if (selected.length === 0) return;

    Swal.fire({
        title: 'Delete Selected?',
        text: `You are about to permanently delete ${selected.length} applicant(s).`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        confirmButtonText: 'Yes, delete!'
    }).then((result) => {
        if (result.isConfirmed) {
            Promise.all(selected.map(item => {
                const path = item.source === 'perm' ? 'perm_entries/' : 'temp_entries/';
                return db.ref(path + item.id).remove();
            })).then(() => {
                Swal.fire('Deleted!', `${selected.length} applicant(s) deleted.`, 'success');
            });
        }
    });
}

// Frontend Spin to Win Logic
let isSpinning = false;
function spinToWin() {
    if (isSpinning) return;

    const wheel = document.getElementById('spinWheel');
    const btn = document.getElementById('spinBtn');

    if (!wheel || !btn) return;

    isSpinning = true;

    // Disable button to prevent spam clicks
    btn.style.opacity = '0.7';
    btn.style.cursor = 'not-allowed';
    btn.innerText = '...';

    // Rotate to 1890 degrees (5 full spins + 90 deg offset) to land on the 240-300 deg segment
    wheel.style.transform = `rotate(1890deg)`;

    // Wait for the 4s CSS transition + 0.5s buffer
    setTimeout(() => {
        Swal.fire({
            title: '🎉 You Won!',
            text: 'Congratulations! You have successfully unlocked the ₹1 lucky draw entry. Please fill out the form below to claim your spot.',
            icon: 'success',
            confirmButtonText: 'Fill Form',
            confirmButtonColor: 'var(--primary-color)'
        }).then(() => {
            // Unlock form
            const lockedMsg = document.getElementById('lockedFormMessage');
            const form = document.getElementById('entryForm');

            if (lockedMsg) lockedMsg.style.display = 'none';
            if (form) {
                form.style.display = 'block';
                // Scroll down to the form
                form.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });
    }, 4200);
}
