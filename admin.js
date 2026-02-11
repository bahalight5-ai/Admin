// =================== التهيئة والمتغيرات العامة ===================

// Firebase Configuration
const firebaseConfig = {
    apiKey: "AIzaSyDOUiE3jQnZysRwPh3geKiSz9PG9yya62w",
    authDomain: "dandan-580bc.firebaseapp.com",
    databaseURL: "https://dandan-580bc-default-rtdb.firebaseio.com",
    projectId: "dandan-580bc",
    storageBucket: "dandan-580bc.firebasestorage.app",
    messagingSenderId: "387449211176",
    appId: "1:387449211176:web:132e70689d64da7898a81d",
    measurementId: "G-MVQ2P9159B"
};

// المتغيرات العامة
let app, db, currentAdmin, revenueChart;
let activeChatId = null;
let activeChatListener = null;
let supportChats = [];
let currentChatTicket = null;
let gameOrdersData = [];
let currentGameOrdersPage = 1;
let usersData = [];
let filteredUsersData = [];
let currentUsersPage = 1;
let balanceOrdersData = [];
let productsData = [];
let notificationsData = [];
// ================== P2P Variables ==================
let p2pData = {
    listings: [],
    transactions: [],
    disputes: [],
    reports: [],
    topSellers: []
};

let currentP2PTab = 'listings';
let listingsPage = 1;
let transactionsPage = 1;

// =================== التهيئة الأولية ===================

document.addEventListener('DOMContentLoaded', function() {
    console.log('بدء تحميل لوحة المشرفين...');
    
    // تهيئة Firebase
    try {
        app = firebase.initializeApp(firebaseConfig);
        db = firebase.database();
        console.log('تم تهيئة Firebase بنجاح');
    } catch (error) {
        console.error('خطأ في تهيئة Firebase:', error);
        showToast('خطأ في تهيئة قاعدة البيانات', 'error');
        return;
    }
    
    // التحقق من تسجيل دخول المشرف
    const savedAdmin = localStorage.getItem('blackstore_admin');
    if (savedAdmin) {
        try {
            currentAdmin = JSON.parse(savedAdmin);
            showAdminDashboard();
            initializeDashboard();
        } catch (error) {
            console.error('خطأ في تحميل بيانات المشرف:', error);
            showAdminLogin();
        }
    } else {
        showAdminLogin();
    }
});

// =================== الوظائف الأساسية ===================

function showAdminLogin() {
    document.getElementById('adminLogin').style.display = 'flex';
    document.getElementById('adminDashboard').style.display = 'none';
}

function showAdminDashboard() {
    document.getElementById('adminLogin').style.display = 'none';
    document.getElementById('adminDashboard').style.display = 'block';
    
    // تحديث معلومات المشرف
    if (currentAdmin) {
        document.getElementById('adminName').textContent = currentAdmin.name || 'المشرف';
        document.getElementById('adminRole').textContent = getRoleText(currentAdmin.role);
    }
}

function getRoleText(role) {
    const roles = {
        'super_admin': 'المشرف الرئيسي',
        'admin': 'مشرف',
        'support': 'دعم فني',
        'moderator': 'مراقب'
    };
    return roles[role] || role;
}

// =================== نظام تسجيل الدخول ===================

async function adminLogin() {
    const username = document.getElementById('adminUsername').value.trim();
    const password = document.getElementById('adminPassword').value;
    
    if (!username || !password) {
        showToast('يرجى إدخال اسم المستخدم وكلمة المرور', 'warning');
        return;
    }
    
    await checkAdminCredentials(username, password);
}

async function checkAdminCredentials(username, password) {
    showLoading();
    
    try {
        const adminsRef = db.ref('admins');
        const snapshot = await adminsRef.once('value');
        
        if (!snapshot.exists()) {
            // إنشاء مشرف افتراضي إذا لم يكن هناك مشرفين
            await createDefaultAdmin(username, password);
            return;
        }
        
        // البحث عن المشرف
        const admins = snapshot.val();
        const adminEntry = Object.entries(admins).find(([id, adminData]) => 
            adminData.username === username && adminData.password === password
        );
        
        if (adminEntry) {
            const [id, adminData] = adminEntry;
            currentAdmin = {
                id,
                ...adminData
            };
            
            // حفظ في التخزين المحلي
            localStorage.setItem('blackstore_admin', JSON.stringify(currentAdmin));
            
            // تحديث آخر تسجيل دخول
            await db.ref(`admins/${id}`).update({
                lastLogin: Date.now()
            });
            
            hideLoading();
            showToast('تم تسجيل الدخول بنجاح', 'success');
            showAdminDashboard();
            initializeDashboard();
        } else {
            hideLoading();
            showToast('اسم المستخدم أو كلمة المرور غير صحيحة', 'error');
        }
        
    } catch (error) {
        console.error('خطأ في تسجيل الدخول:', error);
        hideLoading();
        showToast('حدث خطأ أثناء تسجيل الدخول', 'error');
    }
}

async function createDefaultAdmin(username, password) {
    try {
        const defaultAdmin = {
            name: 'المشرف الرئيسي',
            username: username,
            password: password,
            role: 'super_admin',
            email: 'admin@blackstore.com',
            createdAt: Date.now(),
            lastLogin: Date.now(),
            status: 'active'
        };
        
        const newAdminRef = await db.ref('admins').push(defaultAdmin);
        
        currentAdmin = {
            id: newAdminRef.key,
            ...defaultAdmin
        };
        
        localStorage.setItem('blackstore_admin', JSON.stringify(currentAdmin));
        
        hideLoading();
        showToast('تم إنشاء حساب المشرف الرئيسي بنجاح', 'success');
        showAdminDashboard();
        initializeDashboard();
        
    } catch (error) {
        console.error('خطأ في إنشاء المشرف الافتراضي:', error);
        hideLoading();
        showToast('حدث خطأ أثناء إنشاء حساب المشرف', 'error');
    }
}

// =================== تهيئة لوحة التحكم ===================

function initializeDashboard() {
    // تهيئة الوقت
    updateCurrentTime();
    setInterval(updateCurrentTime, 1000);
    
    // تهيئة التنقل
    setupNavigation();
    
    // تهيئة الإشعارات
    initNotifications();
    
    // تحميل بيانات لوحة التحكم
    loadDashboardData();
    
    // إعداد مستمعي الأحداث
    setupEventListeners();
    
    // تحديث عدادات المحادثات
    updateAllChatsCounts();
    
    // تحميل الإشعارات التلقائية
    loadNotificationPanel();
    setInterval(loadNotificationPanel, 30000);
}

function updateCurrentTime() {
    const now = new Date();
    const timeString = now.toLocaleTimeString('ar-SA', {
        hour12: true,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
    
    const timeElement = document.getElementById('currentTime');
    if (timeElement) {
        timeElement.textContent = timeString;
    }
}

// =================== نظام التنقل ===================

function setupNavigation() {
    console.log('إعداد التنقل بين الأقسام...');
    
    const navLinks = document.querySelectorAll('.nav-link');
    const navIndicator = document.getElementById('navIndicator');
    
    if (navLinks.length === 0) {
        console.error('لم يتم العثور على روابط التنقل!');
        return;
    }
    
    // تحديث المؤشر للرابط النشط
    const activeLink = document.querySelector('.nav-link.active');
    if (activeLink) {
        updateNavIndicator(activeLink);
    }
    
    // إضافة مستمعي الأحداث
    navLinks.forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            
            // إزالة النشاط من جميع الروابط
            navLinks.forEach(l => l.classList.remove('active'));
            
            // إضافة النشاط للرابط المضغوط
            this.classList.add('active');
            
            // تحديث المؤشر
            updateNavIndicator(this);
            
            // تحميل القسم المحدد
            const sectionId = this.getAttribute('data-section');
            if (sectionId) {
                loadSection(sectionId);
            }
        });
    });
    
    console.log('تم إعداد التنقل بنجاح');
}

function updateNavIndicator(activeLink) {
    const navIndicator = document.getElementById('navIndicator');
    if (!navIndicator || !activeLink) return;
    
    const linkRect = activeLink.getBoundingClientRect();
    const navMenu = activeLink.closest('.nav-menu');
    if (!navMenu) return;
    
    const menuRect = navMenu.getBoundingClientRect();
    
    navIndicator.style.width = `${linkRect.width}px`;
    navIndicator.style.transform = `translateX(${linkRect.left - menuRect.left}px)`;
}

function loadSection(sectionId) {
    console.log(`تحميل القسم: ${sectionId}`);
    
    // إخفاء جميع الأقسام
    document.querySelectorAll('.content-section').forEach(section => {
        section.classList.remove('active');
    });
    
    // إظهار القسم المحدد
    const activeSection = document.getElementById(sectionId);
    if (activeSection) {
        activeSection.classList.add('active');
        console.log(`تم إظهار القسم: ${sectionId}`);
        
        // تحميل بيانات القسم
        switch(sectionId) {
            case 'dashboard':
                loadDashboardData();
                break;
            case 'users':
                loadUsersData();
                break;
            case 'balance-orders':
                loadBalanceOrders();
                break;
            case 'game-orders':
                loadGameOrders();
                break;
            case 'products':
                loadProducts();
                break;
            case 'notifications':
                loadAllNotifications();
                break;
            case 'support':
                console.log('تحميل قسم الدعم الفني...');
                loadSupportContent('waiting');
                break;
            case 'settings':
                loadSettings();
                break;
        }
    } else {
        console.error(`القسم ${sectionId} غير موجود!`);
    }
}
// ================== P2P Management Functions ==================

async function loadP2PData() {
    showLoading();
    try {
        // Load all P2P data
        await Promise.all([
            loadP2PListings(),
            loadP2PTransactions(),
            loadP2PDisputes(),
            loadP2PReports(),
            loadTopSellers(),
            updateP2PStats()
        ]);
        
        hideLoading();
        showToast('تم تحديث بيانات P2P بنجاح', 'success');
    } catch (error) {
        console.error('Error loading P2P data:', error);
        hideLoading();
        showToast('حدث خطأ في تحميل بيانات P2P', 'error');
    }
}

async function loadP2PListings() {
    try {
        const listings = await getFromFirebase('p2p_listings');
        p2pData.listings = [];
        
        if (listings) {
            p2pData.listings = Object.entries(listings).map(([id, listing]) => ({ 
                id, 
                ...listing,
                createdAt: listing.createdAt || Date.now(),
                status: listing.status || 'available',
                sellerName: listing.sellerName || 'غير معروف',
                game: listing.game || 'other',
                price: listing.price || 0,
                views: listing.views || 0,
                likes: listing.likes || 0
            }));
            
            // Sort by newest first
            p2pData.listings.sort((a, b) => b.createdAt - a.createdAt);
        }
        
        updateListingsTab();
        updateListingsCount();
    } catch (error) {
        console.error('Error loading P2P listings:', error);
    }
}

async function loadP2PTransactions() {
    try {
        const transactions = await getFromFirebase('p2p_transactions');
        p2pData.transactions = [];
        
        if (transactions) {
            p2pData.transactions = Object.entries(transactions).map(([id, transaction]) => ({ 
                id, 
                ...transaction,
                createdAt: transaction.createdAt || Date.now(),
                status: transaction.status || 'pending',
                price: transaction.price || 0,
                fees: transaction.fees || 0,
                total: transaction.total || 0
            }));
            
            // Sort by newest first
            p2pData.transactions.sort((a, b) => b.createdAt - a.createdAt);
        }
        
        updateTransactionsTab();
        updateTransactionsCount();
    } catch (error) {
        console.error('Error loading P2P transactions:', error);
    }
}

async function loadP2PDisputes() {
    try {
        const disputes = await getFromFirebase('p2p_disputes');
        p2pData.disputes = [];
        
        if (disputes) {
            p2pData.disputes = Object.entries(disputes).map(([id, dispute]) => ({ 
                id, 
                ...dispute,
                createdAt: dispute.createdAt || Date.now(),
                status: dispute.status || 'open',
                type: dispute.type || 'general'
            }));
            
            // Sort by newest first
            p2pData.disputes.sort((a, b) => b.createdAt - a.createdAt);
        }
        
        updateDisputesTab();
        updateDisputesCount();
    } catch (error) {
        console.error('Error loading P2P disputes:', error);
    }
}

async function loadP2PReports() {
    try {
        const reports = await getFromFirebase('reports');
        p2pData.reports = [];
        
        if (reports) {
            p2pData.reports = Object.entries(reports).map(([id, report]) => ({ 
                id, 
                ...report,
                timestamp: report.timestamp || Date.now(),
                status: report.status || 'pending',
                type: report.type || 'general'
            }));
            
            // Sort by newest first
            p2pData.reports.sort((a, b) => b.timestamp - a.timestamp);
        }
        
        updateReportsTab();
        updateReportsCount();
    } catch (error) {
        console.error('Error loading P2P reports:', error);
    }
}

async function loadTopSellers() {
    try {
        const users = await getFromFirebase('users');
        p2pData.topSellers = [];
        
        if (users) {
            // Filter users with successful sales
            const sellers = Object.entries(users)
                .map(([id, user]) => ({
                    id,
                    name: user.name || 'غير معروف',
                    successfulSales: user.successfulSales || 0,
                    totalSalesAmount: user.totalSalesAmount || 0,
                    rating: user.rating || 0,
                    createdAt: user.createdAt || Date.now()
                }))
                .filter(seller => seller.successfulSales > 0)
                .sort((a, b) => b.successfulSales - a.successfulSales)
                .slice(0, 10);
            
            p2pData.topSellers = sellers;
        }
        
        updateTopSellersTab();
    } catch (error) {
        console.error('Error loading top sellers:', error);
    }
}

async function updateP2PStats() {
    try {
        // Calculate total P2P volume
        const totalVolume = p2pData.transactions
            .filter(t => t.status === 'completed')
            .reduce((sum, transaction) => sum + (transaction.price || 0), 0);
        
        // Active deals (under_review, active)
        const activeDeals = p2pData.transactions.filter(t => 
            ['under_review', 'active'].includes(t.status)
        ).length;
        
        // Active sellers (with active listings)
        const activeSellers = new Set(
            p2pData.listings
                .filter(l => l.status === 'available')
                .map(l => l.sellerId)
        ).size;
        
        // Platform revenue (4% of completed transactions)
        const platformRevenue = p2pData.transactions
            .filter(t => t.status === 'completed')
            .reduce((sum, transaction) => sum + (transaction.fees || 0), 0);
        
        // Update UI
        document.getElementById('totalP2PVolume').innerHTML = `${totalVolume.toLocaleString()} <span>ج.س</span>`;
        document.getElementById('activeP2PDeals').innerHTML = `${activeDeals} <span>صفقة</span>`;
        document.getElementById('activeSellers').innerHTML = `${activeSellers} <span>بائع</span>`;
        document.getElementById('platformRevenue').innerHTML = `${platformRevenue.toLocaleString()} <span>ج.س</span>`;
    } catch (error) {
        console.error('Error updating P2P stats:', error);
    }
}// Helper functions
function getGameName(gameCode) {
    const games = {
        'pubg': 'PUBG Mobile',
        'freefire': 'Free Fire',
        'fortnite': 'Fortnite',
        'cod': 'Call of Duty',
        'genshin': 'Genshin Impact',
        'mobile_legends': 'Mobile Legends',
        'clash_of_clans': 'Clash of Clans',
        'roblox': 'Roblox',
        'other': 'لعبة أخرى'
    };
    return games[gameCode] || gameCode;
}
// ================== P2P Helper Functions ==================

function getGameIcon(gameCode) {
    const gameIcons = {
        'pubg': '🔫',
        'freefire': '🔥',
        'fortnite': '🎯',
        'cod': '💀',
        'genshin': '⭐',
        'mobile_legends': '⚔️',
        'clash_of_clans': '🏰',
        'roblox': '🎮',
        'other': '🎲',
        'pubg_mobile': '🔫',
        'call_of_duty': '💀',
        'genshin_impact': '⭐'
    };
    return gameIcons[gameCode] || '🎮';
}

function getGameName(gameCode) {
    const games = {
        'pubg': 'PUBG Mobile',
        'pubg_mobile': 'PUBG Mobile',
        'freefire': 'Free Fire',
        'fortnite': 'Fortnite',
        'cod': 'Call of Duty Mobile',
        'call_of_duty': 'Call of Duty Mobile',
        'genshin': 'Genshin Impact',
        'genshin_impact': 'Genshin Impact',
        'mobile_legends': 'Mobile Legends',
        'clash_of_clans': 'Clash of Clans',
        'roblox': 'Roblox',
        'other': 'لعبة أخرى'
    };
    return games[gameCode] || gameCode || 'لعبة غير معروفة';
}

function getStatusText(status) {
    const statuses = {
        'available': 'متاح',
        'under_review': 'قيد الفحص',
        'sold': 'مباع',
        'suspended': 'موقوف',
        'pending': 'قيد الانتظار',
        'active': 'نشط',
        'completed': 'مكتمل',
        'cancelled': 'ملغي',
        'disputed': 'متنازع عليها',
        'open': 'مفتوح',
        'resolved': 'تم الحل',
        'escrow': 'محتجز',
        'waiting': 'بانتظار'
    };
    return statuses[status] || status || 'غير محدد';
}

function getReportTypeText(type) {
    const types = {
        'fraud': 'احتيال',
        'scam': 'نصب',
        'fake_account': 'حساب مزيف',
        'inappropriate_content': 'محتوى غير لائق',
        'other': 'أخرى',
        'general': 'عام'
    };
    return types[type] || type || 'أخرى';
}

function formatDate(timestamp) {
    if (!timestamp) return '---';
    try {
        const date = new Date(timestamp);
        if (isNaN(date.getTime())) return '---';
        
        const now = new Date();
        const diff = now - date;
        const minutes = Math.floor(diff / (1000 * 60));
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        
        if (minutes < 1) return 'الآن';
        if (minutes < 60) return `منذ ${minutes} دقيقة`;
        if (hours < 24) return `منذ ${hours} ساعة`;
        if (days < 7) return `منذ ${days} يوم`;
        
        return date.toLocaleDateString('ar-SA', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    } catch (error) {
        return '---';
    }
}

function formatCurrency(amount) {
    if (amount === undefined || amount === null) return '0';
    return new Intl.NumberFormat('ar-SA').format(Math.round(amount));
}

function getStatusText(status) {
    const statuses = {
        'available': 'متاح',
        'under_review': 'قيد الفحص',
        'sold': 'مباع',
        'suspended': 'موقوف',
        'pending': 'قيد الانتظار',
        'active': 'نشط',
        'completed': 'مكتمل',
        'cancelled': 'ملغي',
        'disputed': 'متنازع عليها',
        'open': 'مفتوح',
        'resolved': 'تم الحل'
    };
    return statuses[status] || status;
}

function getReportTypeText(type) {
    const types = {
        'fraud': 'احتيال',
        'scam': 'نصب',
        'fake_account': 'حساب مزيف',
        'inappropriate_content': 'محتوى غير لائق',
        'other': 'أخرى'
    };
    return types[type] || type;
}

function formatDate(timestamp) {
    if (!timestamp) return '---';
    const date = new Date(timestamp);
    return date.toLocaleDateString('ar-SA');
}

// Update count functions
function updateListingsCount() {
    const total = p2pData.listings.length;
    document.getElementById('listingsCount').textContent = total;
}

function updateTransactionsCount() {
    const total = p2pData.transactions.length;
    document.getElementById('transactionsCount').textContent = total;
}

function updateDisputesCount() {
    const total = p2pData.disputes.length;
    document.getElementById('disputesCount').textContent = total;
}

function updateReportsCount() {
    const total = p2pData.reports.length;
    document.getElementById('reportsCount').textContent = total;
}// Quick actions
async function approveAllListings() {
    if (confirm('هل أنت متأكد من الموافقة على جميع الإعلانات النشطة؟')) {
        showLoading();
        try {
            const listings = await getFromFirebase('p2p_listings');
            const updates = {};
            
            Object.entries(listings).forEach(([id, listing]) => {
                if (listing.status === 'under_review') {
                    updates[`p2p_listings/${id}/status`] = 'available';
                }
            });
            
            await batchUpdateFirebase(updates);
            showToast('تمت الموافقة على جميع الإعلانات', 'success');
            await loadP2PData();
        } catch (error) {
            showToast('حدث خطأ أثناء الموافقة على الإعلانات', 'error');
        } finally {
            hideLoading();
        }
    }
}

async function suspendSuspiciousListings() {
    if (confirm('هل تريد تعليق جميع الإعلانات المشبوهة تلقائياً؟')) {
        showLoading();
        try {
            const listings = await getFromFirebase('p2p_listings');
            const updates = {};
            
            Object.entries(listings).forEach(([id, listing]) => {
                if (listing.status === 'available') {
                    // Check for suspicious patterns
                    const isSuspicious = listing.price < 100 || // Very cheap
                        !listing.description || // No description
                        listing.description.length < 10; // Very short description
                    
                    if (isSuspicious) {
                        updates[`p2p_listings/${id}/status`] = 'suspended';
                        updates[`p2p_listings/${id}/suspendedReason`] = 'مشبوه - فحص آلي';
                    }
                }
            });
            
            await batchUpdateFirebase(updates);
            showToast('تم تعليق الإعلانات المشبوهة', 'warning');
            await loadP2PData();
        } catch (error) {
            showToast('حدث خطأ أثناء تعليق الإعلانات', 'error');
        } finally {
            hideLoading();
        }
    }
}

async function resolveAllDisputes() {
    if (confirm('هل تريد حل جميع المشاكل المفتوحة؟')) {
        showLoading();
        try {
            const disputes = await getFromFirebase('p2p_disputes');
            const updates = {};
            
            Object.entries(disputes).forEach(([id, dispute]) => {
                if (dispute.status === 'open' || dispute.status === 'under_review') {
                    updates[`p2p_disputes/${id}/status`] = 'resolved';
                    updates[`p2p_disputes/${id}/resolution`] = 'تم الحل تلقائياً بواسطة المشرف';
                    updates[`p2p_disputes/${id}/resolvedAt`] = Date.now();
                    updates[`p2p_disputes/${id}/resolvedBy`] = currentAdmin?.name || 'المشرف';
                }
            });
            
            await batchUpdateFirebase(updates);
            showToast('تم حل جميع المشاكل', 'success');
            await loadP2PData();
        } catch (error) {
            showToast('حدث خطأ أثناء حل المشاكل', 'error');
        } finally {
            hideLoading();
        }
    }
}

async function generateP2PReport() {
    showLoading();
    try {
        const reportData = {
            totalListings: p2pData.listings.length,
            activeListings: p2pData.listings.filter(l => l.status === 'available').length,
            totalTransactions: p2pData.transactions.length,
            completedTransactions: p2pData.transactions.filter(t => t.status === 'completed').length,
            totalVolume: p2pData.transactions
                .filter(t => t.status === 'completed')
                .reduce((sum, t) => sum + (t.price || 0), 0),
            platformRevenue: p2pData.transactions
                .filter(t => t.status === 'completed')
                .reduce((sum, t) => sum + (t.fees || 0), 0),
            activeSellers: new Set(
                p2pData.listings
                .filter(l => l.status === 'available')
                .map(l => l.sellerId)
            ).size,
            generatedAt: Date.now(),
            generatedBy: currentAdmin?.name || 'المشرف'
        };
        
        // Save report to Firebase
        await pushToFirebase('p2p_reports', reportData);
        
        // Create downloadable report
        const reportText = `
تقرير نظام P2P - الشهري
========================
تاريخ التوليد: ${new Date().toLocaleString('ar-SA')}
المشرف: ${currentAdmin?.name || 'غير معروف'}

الإحصائيات:
-----------
• إجمالي الإعلانات: ${reportData.totalListings}
• الإعلانات النشطة: ${reportData.activeListings}
• إجمالي المعاملات: ${reportData.totalTransactions}
• المعاملات المكتملة: ${reportData.completedTransactions}
• حجم الصفقات: ${reportData.totalVolume.toLocaleString()} ج.س
• إيرادات المنصة: ${reportData.platformRevenue.toLocaleString()} ج.س
• البائعون النشطون: ${reportData.activeSellers}

التوصيات:
---------
1. مراقبة الصفقات الكبيرة
2. تفعيل التحقق من البائعين الجدد
3. تحديث سياسات الاسترداد
4. تحسين تجربة المستخدم

        `;
        
        // Create download link
        const blob = new Blob([reportText], { type: 'text/plain' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `p2p_report_${new Date().toISOString().split('T')[0]}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        
        showToast('تم إنشاء التقرير وتحميله', 'success');
    } catch (error) {
        showToast('حدث خطأ أثناء إنشاء التقرير', 'error');
    } finally {
        hideLoading();
    }
}

// =================== نظام الإشعارات ===================

function initNotifications() {
    const notificationBtn = document.getElementById('notificationBtn');
    const notificationPanel = document.getElementById('notificationPanel');
    const closeBtn = document.getElementById('closeNotifications');
    
    if (notificationBtn && notificationPanel) {
        notificationBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            notificationPanel.classList.toggle('show');
            loadNotificationPanel();
        });
    }
    
    if (closeBtn) {
        closeBtn.addEventListener('click', function() {
            notificationPanel.classList.remove('show');
        });
    }
    
    // إغلاق لوحة الإشعارات عند النقر خارجها
    document.addEventListener('click', function(e) {
        if (notificationPanel && !notificationPanel.contains(e.target) && 
            notificationBtn && !notificationBtn.contains(e.target)) {
            notificationPanel.classList.remove('show');
        }
    });
}

async function loadNotificationPanel() {
    try {
        const snapshot = await db.ref('orders').once('value');
        if (!snapshot.exists()) return;
        
        const ordersData = snapshot.val();
        const pendingOrders = [];
        
        // جمع الطلبات المعلقة
        Object.keys(ordersData).forEach(userId => {
            const userOrders = ordersData[userId];
            
            if (userOrders && typeof userOrders === 'object') {
                Object.keys(userOrders).forEach(orderId => {
                    const order = userOrders[orderId];
                    
                    if (order && order.status === 'pending') {
                        pendingOrders.push({
                            id: orderId,
                            userId,
                            ...order
                        });
                    }
                });
            }
        });
        
        // ترتيب حسب التاريخ (الأحدث أولاً) وأخذ 5 فقط
        pendingOrders.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        const recentNotifications = pendingOrders.slice(0, 5);
        
        updateNotificationPanelUI(recentNotifications);
        
    } catch (error) {
        console.error('خطأ في تحميل الإشعارات:', error);
    }
}

function updateNotificationPanelUI(notifications) {
    const container = document.getElementById('notificationList');
    const badge = document.getElementById('notificationCount');
    
    if (!container) return;
    
    if (notifications.length === 0) {
        container.innerHTML = `
            <div class="no-data">
                <i class="fas fa-bell-slash"></i>
                <p>لا توجد إشعارات جديدة</p>
            </div>
        `;
        if (badge) badge.style.display = 'none';
        return;
    }
    
    // تحديث العداد
    if (badge) {
        badge.textContent = notifications.length > 99 ? '99+' : notifications.length;
        badge.style.display = 'flex';
    }
    
    container.innerHTML = notifications.map(notification => {
        const timeAgo = getTimeAgo(notification.createdAt);
        let message = '';
        
        if (notification.type === 'balance') {
            message = `طلب شحن محفظة جديد بقيمة ${formatCurrency(notification.amount)} ج.س`;
        } else if (notification.type === 'game') {
            message = `طلب شحن ${notification.gameName || 'لعبة'} جديد بقيمة ${formatCurrency(notification.amount)} ج.س`;
        } else {
            message = notification.title || 'طلب جديد';
        }
        
        return `
            <div class="notification-item">
                <div class="notification-icon warning">
                    <i class="fas fa-clock"></i>
                </div>
                <div class="notification-content">
                    <p>${message}</p>
                    <span class="notification-time">${timeAgo}</span>
                </div>
            </div>
        `;
    }).join('');
}

// =================== إعداد مستمعي الأحداث ===================

function setupEventListeners() {
    // تصفية التاريخ
    const dateFilter = document.getElementById('dateFilter');
    if (dateFilter) {
        dateFilter.addEventListener('change', loadDashboardData);
    }
    
    // إعداد أقسام المستخدمين
    initUsersSection();
    
    // إعداد أقسام طلبات الألعاب
    initGameOrdersSection();
    
    // إعداد أقسام المنتجات
    initProductsSection();
    
    // إعداد أقسام الإشعارات
    initNotificationsSection();
    
    // إعداد أقسام الدعم
    initSupportSection();
    
    // إعداد أقسام الإعدادات
    initSettingsSection();
    
    // تحديث حجم النافذة
    window.addEventListener('resize', function() {
        const activeLink = document.querySelector('.nav-link.active');
        if (activeLink) {
            updateNavIndicator(activeLink);
        }
    });
}

function initUsersSection() {
    // البحث عن المستخدمين
    const userSearch = document.getElementById('userSearch');
    if (userSearch) {
        userSearch.addEventListener('input', filterUsers);
    }
    
    // تصفية المستخدمين
    const userFilter = document.getElementById('userFilter');
    const userBalanceFilter = document.getElementById('userBalanceFilter');
    const userDateFrom = document.getElementById('userDateFrom');
    const userDateTo = document.getElementById('userDateTo');
    
    if (userFilter) userFilter.addEventListener('change', filterUsers);
    if (userBalanceFilter) userBalanceFilter.addEventListener('change', filterUsers);
    if (userDateFrom) userDateFrom.addEventListener('change', filterUsers);
    if (userDateTo) userDateTo.addEventListener('change', filterUsers);
    
    // تحديد جميع المستخدمين
    const selectAllUsers = document.getElementById('selectAllUsers');
    if (selectAllUsers) {
        selectAllUsers.addEventListener('change', function() {
            const checkboxes = document.querySelectorAll('#usersTableBody input[type="checkbox"]');
            checkboxes.forEach(checkbox => {
                checkbox.checked = this.checked;
            });
        });
    }
}

function initGameOrdersSection() {
    // البحث عن طلبات الألعاب
    const gameOrdersSearch = document.getElementById('gameOrdersSearch');
    if (gameOrdersSearch) {
        gameOrdersSearch.addEventListener('input', filterGameOrders);
    }
    
    // تصفية طلبات الألعاب
    const gameOrdersFilter = document.getElementById('gameOrdersFilter');
    if (gameOrdersFilter) {
        gameOrdersFilter.addEventListener('change', filterGameOrders);
    }
    
    // تبويبات طلبات الألعاب
    const gameOrderTabs = document.querySelectorAll('#game-orders .order-tab');
    gameOrderTabs.forEach(tab => {
        tab.addEventListener('click', function() {
            gameOrderTabs.forEach(t => t.classList.remove('active'));
            this.classList.add('active');
            
            const status = this.getAttribute('data-status');
            filterGameOrders(status);
        });
    });
}

function initProductsSection() {
    // البحث عن المنتجات
    const productSearch = document.getElementById('productSearch');
    if (productSearch) {
        productSearch.addEventListener('input', filterProducts);
    }
    
    // تصنيف المنتجات
    const productCategory = document.getElementById('productCategory');
    if (productCategory) {
        productCategory.addEventListener('change', filterProducts);
    }
}

function initNotificationsSection() {
    // تبويبات الإشعارات
    const notificationTabs = document.querySelectorAll('.notification-tab');
    notificationTabs.forEach(tab => {
        tab.addEventListener('click', function() {
            notificationTabs.forEach(t => t.classList.remove('active'));
            this.classList.add('active');
            const type = this.getAttribute('data-type');
            filterNotifications(type);
        });
    });
}

function initSupportSection() {
    console.log('إعداد قسم الدعم الفني...');
    
    setTimeout(() => {
        let supportTabs = document.querySelectorAll('.support-tab');
        
        if (supportTabs.length === 0) {
            supportTabs = document.querySelectorAll('.support-tabs .tab');
            console.log('تم البحث بأسماء أخرى، العدد:', supportTabs.length);
        }
        
        if (supportTabs.length === 0) {
            const supportSection = document.getElementById('support');
            if (supportSection) {
                supportTabs = supportSection.querySelectorAll('button[data-type]');
                console.log('تم البحث في قسم الدعم، العدد:', supportTabs.length);
            }
        }
        
        if (supportTabs.length === 0) {
            console.error('لم يتم العثور على تبويبات الدعم بعد عدة محاولات!');
            return;
        }
        
        console.log(`تم العثور على ${supportTabs.length} تبويب للدعم`);
        
        supportTabs.forEach(tab => {
            tab.addEventListener('click', function(e) {
                e.preventDefault();
                
                supportTabs.forEach(t => t.classList.remove('active'));
                this.classList.add('active');
                
                const type = this.getAttribute('data-type');
                if (type) {
                    console.log(`نقر على تبويب: ${type}`);
                    loadSupportContent(type);
                }
            });
        });
        
        const defaultTab = document.querySelector('.support-tab.active');
        if (defaultTab) {
            const defaultType = defaultTab.getAttribute('data-type') || 'waiting';
            console.log('التبويب الافتراضي:', defaultType);
            loadSupportContent(defaultType);
        } else {
            console.log('لا يوجد تبويب نشط، استخدام waiting كافتراضي');
            loadSupportContent('waiting');
        }
        
    }, 100);
}

async function updateAllChatsCounts() {
    try {
        const snapshot = await db.ref('support_chats').once('value');
        
        if (!snapshot.exists()) {
            updateWaitingChatsCount(0);
            updateActiveChatsCount(0);
            updateClosedChatsCount(0);
            return;
        }
        
        const chatsData = snapshot.val();
        
        let waitingCount = 0;
        let activeCount = 0;
        let closedCount = 0;
        
        Object.values(chatsData).forEach(chat => {
            if (!chat || !chat.status) return;
            
            switch(chat.status) {
                case 'waiting':
                    waitingCount++;
                    break;
                case 'active':
                case 'connected':
                    activeCount++;
                    break;
                case 'closed':
                    closedCount++;
                    break;
            }
        });
        
        updateWaitingChatsCount(waitingCount);
        updateActiveChatsCount(activeCount);
        updateClosedChatsCount(closedCount);
        
    } catch (error) {
        console.error('خطأ في تحديث أعداد المحادثات:', error);
    }
}

function updateWaitingChatsCount(count) {
    const waitingChatsCount = document.getElementById('waitingChatsCount');
    if (waitingChatsCount) {
        waitingChatsCount.textContent = count;
        waitingChatsCount.style.display = count > 0 ? 'flex' : 'none';
    }
}

function updateActiveChatsCount(count) {
    const activeChatsCount = document.getElementById('activeChatsCount');
    if (activeChatsCount) {
        activeChatsCount.textContent = count;
        activeChatsCount.style.display = count > 0 ? 'flex' : 'none';
    }
}

function updateClosedChatsCount(count) {
    const closedChatsCount = document.getElementById('closedChatsCount');
    if (closedChatsCount) {
        closedChatsCount.textContent = count;
        closedChatsCount.style.display = count > 0 ? 'flex' : 'none';
    }
}

function initSettingsSection() {
    // تبويبات الإعدادات
    const settingsTabs = document.querySelectorAll('.settings-tab');
    settingsTabs.forEach(tab => {
        tab.addEventListener('click', function() {
            settingsTabs.forEach(t => t.classList.remove('active'));
            this.classList.add('active');
            
            // إخفاء جميع أقسام الإعدادات
            document.querySelectorAll('.settings-section').forEach(section => {
                section.classList.remove('active');
            });
            
            // إظهار القسم المحدد
            const tabId = this.getAttribute('data-tab');
            const section = document.getElementById(tabId + 'Settings');
            if (section) section.classList.add('active');
        });
    });
}

// =================== الأدوات المساعدة ===================

function showLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) overlay.style.display = 'flex';
}

function hideLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) overlay.style.display = 'none';
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    
    const toast = document.createElement('div');
    
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <i class="fas fa-${getToastIcon(type)}"></i>
        <span>${message}</span>
    `;
    
    container.appendChild(toast);
    
    // إزالة الرسالة بعد 5 ثواني
    setTimeout(() => {
        if (toast.parentNode === container) {
            container.removeChild(toast);
        }
    }, 5000);
}

function getToastIcon(type) {
    switch(type) {
        case 'success': return 'check-circle';
        case 'error': return 'exclamation-circle';
        case 'warning': return 'exclamation-triangle';
        default: return 'info-circle';
    }
}

function formatCurrency(amount) {
    if (amount === undefined || amount === null) return '0';
    return new Intl.NumberFormat('ar-SA').format(amount);
}

function formatDate(timestamp) {
    if (!timestamp) return 'غير محدد';
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    
    if (days === 0) {
        return 'اليوم';
    } else if (days === 1) {
        return 'أمس';
    } else if (days < 7) {
        return `منذ ${days} أيام`;
    } else {
        return date.toLocaleDateString('ar-SA');
    }
}

function getTimeAgo(timestamp) {
    if (!timestamp) return 'منذ فترة';
    
    const now = Date.now();
    const diff = now - timestamp;
    const minutes = Math.floor(diff / (1000 * 60));
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    
    if (days > 0) return `منذ ${days} يوم`;
    if (hours > 0) return `منذ ${hours} ساعة`;
    if (minutes > 0) return `منذ ${minutes} دقيقة`;
    return 'الآن';
}

function showModal(modalId) {
    const overlay = document.getElementById('modalOverlay');
    const modal = document.getElementById(modalId);
    
    if (overlay) overlay.style.display = 'block';
    if (modal) modal.style.display = 'flex';
    
    if (overlay) {
        overlay.onclick = function(e) {
            if (e.target === overlay) {
                closeModal(modalId);
            }
        };
    }
}
function resetProductForm() {
    const form = document.getElementById('addProductForm');
    if (form) form.reset();
    
    const offersContainer = document.getElementById('offersContainer');
    if (offersContainer) {
        offersContainer.innerHTML = `
            <div class="offer-item">
                <input type="text" placeholder="اسم العرض" class="offer-name">
                <input type="number" placeholder="السعر (ج.س)" class="offer-price">
                <button type="button" class="remove-offer" onclick="removeOfferFromForm(this)">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        `;
    }
    
    // إعادة تعيين النموذج للإضافة
    const modal = document.getElementById('addProductModal');
    const header = modal.querySelector('.modal-header h3');
    const saveBtn = modal.querySelector('.modal-footer .btn-primary');
    
    if (header) {
        header.innerHTML = '<i class="fas fa-plus"></i> إضافة لعبة جديدة';
    }
    
    if (saveBtn) {
        saveBtn.innerHTML = '<i class="fas fa-save"></i> حفظ اللعبة';
        saveBtn.setAttribute('onclick', 'saveProduct()');
    }
    
    delete modal.dataset.editProductId;
}
function closeModal(modalId) {
    const overlay = document.getElementById('modalOverlay');
    const modal = document.getElementById(modalId);
    
    if (overlay) {
        overlay.style.display = 'none';
        overlay.onclick = null;
    }
    
    if (modal) {
        modal.style.display = 'none';
    }
    
    if (modalId === 'addProductModal') {
        resetProductForm();
    }
}

function getStatusText(status) {
    const statusMap = {
        'pending': 'قيد الانتظار',
        'processing': 'قيد المعالجة',
        'completed': 'مكتمل',
        'cancelled': 'ملغي',
        'waiting': 'بانتظار',
        'connected': 'نشط',
        'closed': 'مغلق',
        'active': 'نشط',
        'inactive': 'غير نشط'
    };
    return statusMap[status] || status || 'غير محدد';
}

// =================== لوحة التحكم الرئيسية ===================

async function loadDashboardData() {
    try {
        showLoading();
        
        // جلب البيانات من Firebase
        const [usersSnapshot, ordersSnapshot] = await Promise.all([
            db.ref('users').once('value'),
            db.ref('orders').once('value')
        ]);
        
        // معالجة بيانات المستخدمين
        const usersData = usersSnapshot.exists() ? usersSnapshot.val() : {};
        const totalUsers = Object.keys(usersData).length;
        
        // حساب مستخدمي اليوم
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayTimestamp = today.getTime();
        
        let todayUsers = 0;
        Object.values(usersData).forEach(user => {
            if (user.createdAt && user.createdAt >= todayTimestamp) {
                todayUsers++;
            }
        });
        
        // معالجة بيانات الطلبات
        const ordersData = ordersSnapshot.exists() ? ordersSnapshot.val() : {};
        
        let totalRevenue = 0;
        let totalOrders = 0;
        let completedOrders = 0;
        let pendingOrders = 0;
        let todayRevenue = 0;
        let todayOrders = 0;
        
        // حساب الإحصائيات من جميع طلبات المستخدمين
        Object.keys(ordersData).forEach(userId => {
            const userOrders = ordersData[userId];
            
            if (userOrders && typeof userOrders === 'object') {
                Object.keys(userOrders).forEach(orderId => {
                    const order = userOrders[orderId];
                    if (order) {
                        totalOrders++;
                        
                        if (order.amount) {
                            totalRevenue += order.amount;
                            
                            if (order.createdAt && order.createdAt >= todayTimestamp) {
                                todayRevenue += order.amount;
                                todayOrders++;
                            }
                        }
                        
                        if (order.status === 'completed') {
                            completedOrders++;
                        } else if (order.status === 'pending') {
                            pendingOrders++;
                        }
                    }
                });
            }
        });
        
        // تحديث الواجهة
        updateDashboardUI({
            totalRevenue,
            totalOrders,
            completedOrders,
            totalUsers,
            todayRevenue,
            todayOrders,
            todayUsers,
            pendingOrders
        });
        
        // تحميل بيانات إضافية
        await Promise.all([
            loadPopularGames(),
            loadRecentActivity(),
            loadMonthlyRevenue()
        ]);
        
        hideLoading();
        
    } catch (error) {
        console.error('خطأ في تحميل بيانات لوحة التحكم:', error);
        hideLoading();
        showToast('حدث خطأ في تحميل البيانات', 'error');
    }
}

function updateDashboardUI(data) {
    // تحديث إحصائيات الرأس
    const todayRevenueEl = document.getElementById('todayRevenue');
    const pendingOrdersEl = document.getElementById('pendingOrders');
    const todayUsersEl = document.getElementById('todayUsers');
    
    if (todayRevenueEl) todayRevenueEl.textContent = `${formatCurrency(data.todayRevenue)} ج.س`;
    if (pendingOrdersEl) pendingOrdersEl.textContent = data.pendingOrders;
    if (todayUsersEl) todayUsersEl.textContent = data.todayUsers;
    
    // تحديث بطاقات لوحة التحكم
    const totalRevenueEl = document.getElementById('totalRevenue');
    const totalOrdersEl = document.getElementById('totalOrders');
    const totalUsersEl = document.getElementById('totalUsers');
    const completedOrdersEl = document.getElementById('completedOrders');
    
    if (totalRevenueEl) totalRevenueEl.innerHTML = `${formatCurrency(data.totalRevenue)} <span>ج.س</span>`;
    if (totalOrdersEl) totalOrdersEl.innerHTML = `${data.totalOrders} <span>طلب</span>`;
    if (totalUsersEl) totalUsersEl.innerHTML = `${data.totalUsers} <span>مستخدم</span>`;
    if (completedOrdersEl) completedOrdersEl.innerHTML = `${data.completedOrders} <span>طلب</span>`;
}

async function loadMonthlyRevenue() {
    try {
        const snapshot = await db.ref('orders').once('value');
        if (!snapshot.exists()) {
            initEmptyChart();
            return;
        }
        
        const ordersData = snapshot.val();
        const monthlyRevenue = new Array(12).fill(0);
        const currentYear = new Date().getFullYear();
        
        // معالجة الطلبات للعام الحالي
        Object.keys(ordersData).forEach(userId => {
            const userOrders = ordersData[userId];
            
            if (userOrders && typeof userOrders === 'object') {
                Object.keys(userOrders).forEach(orderId => {
                    const order = userOrders[orderId];
                    
                    if (order && order.status === 'completed' && order.amount && order.createdAt) {
                        const orderDate = new Date(order.createdAt);
                        if (orderDate.getFullYear() === currentYear) {
                            const month = orderDate.getMonth();
                            monthlyRevenue[month] += order.amount;
                        }
                    }
                });
            }
        });
        
        const currentMonth = new Date().getMonth();
        initRevenueChart(monthlyRevenue.slice(0, currentMonth + 1));
        
    } catch (error) {
        console.error('خطأ في تحميل الإيرادات الشهرية:', error);
        initEmptyChart();
    }
}

function initRevenueChart(monthlyRevenue) {
    const ctx = document.getElementById('revenueChart');
    if (!ctx) return;
    
    if (revenueChart) {
        revenueChart.destroy();
    }
    
    const arabicMonths = [
        'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
        'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
    ];
    
    const currentMonth = new Date().getMonth();
    const displayMonths = arabicMonths.slice(0, currentMonth + 1);
    
    revenueChart = new Chart(ctx.getContext('2d'), {
        type: 'line',
        data: {
            labels: displayMonths,
            datasets: [
                {
                    label: 'هذا العام',
                    data: monthlyRevenue,
                    borderColor: '#667eea',
                    backgroundColor: 'rgba(102, 126, 234, 0.1)',
                    fill: true,
                    tension: 0.4,
                    borderWidth: 2
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    rtl: true,
                    callbacks: {
                        label: function(context) {
                            return `${context.dataset.label}: ${formatCurrency(context.parsed.y)} ج.س`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return formatCurrency(value) + ' ج.س';
                        }
                    }
                }
            }
        }
    });
}

function initEmptyChart() {
    const ctx = document.getElementById('revenueChart');
    if (!ctx) return;
    
    if (revenueChart) {
        revenueChart.destroy();
    }
    
    revenueChart = new Chart(ctx.getContext('2d'), {
        type: 'line',
        data: {
            labels: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو'],
            datasets: [{
                label: 'لا توجد بيانات',
                data: [],
                borderColor: '#e2e8f0',
                backgroundColor: 'rgba(226, 232, 240, 0.1)',
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function() {
                            return '0 ج.س';
                        }
                    }
                }
            }
        }
    });
}

async function loadPopularGames() {
    try {
        const snapshot = await db.ref('orders').once('value');
        if (!snapshot.exists()) {
            showNoGamesData();
            return;
        }
        
        const ordersData = snapshot.val();
        const gameStats = {};
        
        const currentMonth = new Date().getMonth();
        const currentYear = new Date().getFullYear();
        
        Object.keys(ordersData).forEach(userId => {
            const userOrders = ordersData[userId];
            
            if (userOrders && typeof userOrders === 'object') {
                Object.keys(userOrders).forEach(orderId => {
                    const order = userOrders[orderId];
                    
                    if (order && (order.type === 'game' || order.orderType === 'game') && order.gameName && order.createdAt) {
                        const orderDate = new Date(order.createdAt);
                        if (orderDate.getMonth() === currentMonth && orderDate.getFullYear() === currentYear) {
                            const gameName = order.gameName;
                            gameStats[gameName] = (gameStats[gameName] || 0) + 1;
                        }
                    }
                });
            }
        });
        
        const popularGames = Object.entries(gameStats)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 4);
        
        updatePopularGamesUI(popularGames);
        
    } catch (error) {
        console.error('خطأ في تحميل الألعاب الشائعة:', error);
        showNoGamesData();
    }
}

function showNoGamesData() {
    const container = document.getElementById('popularGames');
    if (container) {
        container.innerHTML = `
            <div class="no-data">
                <i class="fas fa-gamepad"></i>
                <p>لا توجد بيانات عن الألعاب</p>
            </div>
        `;
    }
}

function updatePopularGamesUI(games) {
    const container = document.getElementById('popularGames');
    if (!container) return;
    
    if (games.length === 0) {
        showNoGamesData();
        return;
    }
    
    const gameIcons = {
        'PUBG Mobile': '🔫',
        'Free Fire': '🔥',
        'Mobile Legends': '⚔️',
        'Clash of Clans': '🏰',
        'Genshin Impact': '⭐',
        'Fortnite': '🎯',
        'Roblox': '🎮',
        'Call of Duty Mobile': '💀',
        'Mobile Legends: Bang Bang': '⚔️'
    };
    
    const total = games.reduce((sum, [, count]) => sum + count, 0);
    
    container.innerHTML = games.map(([gameName, count]) => {
        const percentage = total > 0 ? Math.round((count / total) * 100) : 0;
        const icon = gameIcons[gameName] || '🎮';
        
        return `
            <div class="game-item">
                <div class="game-icon">${icon}</div>
                <div class="game-info">
                    <h4>${gameName}</h4>
                    <p>${count} طلب هذا الشهر</p>
                </div>
                <div class="game-percentage">
                    <div class="percentage-bar">
                        <div class="percentage-fill" style="width: ${percentage}%;"></div>
                    </div>
                    <span>${percentage}%</span>
                </div>
            </div>
        `;
    }).join('');
}

async function loadRecentActivity() {
    try {
        const ordersSnapshot = await db.ref('orders').once('value');
        
        const activities = [];
        
        if (ordersSnapshot.exists()) {
            const ordersData = ordersSnapshot.val();
            
            Object.keys(ordersData).forEach(userId => {
                const userOrders = ordersData[userId];
                
                if (userOrders && typeof userOrders === 'object') {
                    Object.keys(userOrders).forEach(orderId => {
                        const order = userOrders[orderId];
                        if (order) {
                            activities.push({
                                ...order,
                                userId,
                                orderId,
                                type: 'order'
                            });
                        }
                    });
                }
            });
        }
        
        activities.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        const recentActivities = activities.slice(0, 4);
        
        updateActivityListUI(recentActivities);
        
    } catch (error) {
        console.error('خطأ في تحميل النشاطات الحديثة:', error);
        showNoActivity();
    }
}

function showNoActivity() {
    const container = document.getElementById('activityList');
    if (container) {
        container.innerHTML = `
            <div class="no-data">
                <i class="fas fa-history"></i>
                <p>لا يوجد نشاطات مؤخراً</p>
            </div>
        `;
    }
}

function updateActivityListUI(activities) {
    const container = document.getElementById('activityList');
    if (!container) return;
    
    if (activities.length === 0) {
        showNoActivity();
        return;
    }
    
    container.innerHTML = activities.map(activity => {
        const timeAgo = getTimeAgo(activity.createdAt);
        let icon = 'fas fa-info-circle';
        let iconClass = 'info';
        let message = '';
        
        if (activity.type === 'order') {
            if (activity.orderType === 'balance') {
                message = `طلب شحن محفظة بقيمة ${formatCurrency(activity.amount)} ج.س`;
                icon = activity.status === 'completed' ? 'fas fa-check-circle' : 
                       activity.status === 'pending' ? 'fas fa-clock' : 'fas fa-info-circle';
                iconClass = activity.status === 'completed' ? 'success' : 
                           activity.status === 'pending' ? 'warning' : 'info';
            } else if (activity.orderType === 'game') {
                message = `طلب شحن ${activity.gameName || 'لعبة'} بقيمة ${formatCurrency(activity.amount)} ج.س`;
                icon = 'fas fa-gamepad';
                iconClass = 'warning';
            }
        }
        
        return `
            <div class="activity-item">
                <div class="activity-icon ${iconClass}">
                    <i class="${icon}"></i>
                </div>
                <div class="activity-content">
                    <p>${message}</p>
                    <span class="activity-time">${timeAgo}</span>
                </div>
                <div class="activity-user">
                    <span>طلب</span>
                </div>
            </div>
        `;
    }).join('');
}

// =================== قسم المستخدمين ===================

async function loadUsersData() {
    try {
        showLoading();
        const loadingDiv = document.getElementById('usersLoading');
        const table = document.getElementById('usersTable');
        
        if (loadingDiv) loadingDiv.style.display = 'flex';
        if (table) table.style.display = 'none';
        
        const snapshot = await db.ref('users').once('value');
        
        if (!snapshot.exists()) {
            showNoUsersData();
            hideLoading();
            return;
        }
        
        window.usersData = [];
        window.filteredUsersData = [];
        
        Object.entries(snapshot.val()).forEach(([id, user]) => {
            if (user) {
                window.usersData.push({
                    id,
                    ...user,
                    totalPurchases: 0
                });
            }
        });
        
        await calculateUsersPurchases();
        
        window.usersData.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        window.filteredUsersData = [...window.usersData];
        
        window.currentUsersPage = 1;
        displayUsersPage();
        
        if (loadingDiv) loadingDiv.style.display = 'none';
        if (table) table.style.display = 'table';
        hideLoading();
        
    } catch (error) {
        console.error('خطأ في تحميل بيانات المستخدمين:', error);
        showNoUsersData();
        hideLoading();
        showToast('حدث خطأ في تحميل بيانات المستخدمين', 'error');
    }
}

async function calculateUsersPurchases() {
    try {
        const snapshot = await db.ref('orders').once('value');
        if (!snapshot.exists()) return;
        
        const ordersData = snapshot.val();
        
        window.usersData.forEach(user => user.totalPurchases = 0);
        
        Object.keys(ordersData).forEach(userId => {
            const userOrders = ordersData[userId];
            
            if (userOrders && typeof userOrders === 'object') {
                Object.values(userOrders).forEach(order => {
                    if (order && order.amount && order.status === 'completed') {
                        const user = window.usersData.find(u => u.id === userId);
                        if (user) {
                            user.totalPurchases += order.amount;
                        }
                    }
                });
            }
        });
        
    } catch (error) {
        console.error('خطأ في حساب المشتريات:', error);
    }
}

function showNoUsersData() {
    const tbody = document.getElementById('usersTableBody');
    const loading = document.getElementById('usersLoading');
    
    if (loading) loading.style.display = 'none';
    if (tbody) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="no-data">
                    <i class="fas fa-users"></i>
                    <p>لا يوجد مستخدمين مسجلين</p>
                </td>
            </tr>
        `;
    }
    
    const table = document.getElementById('usersTable');
    if (table) table.style.display = 'table';
}

function displayUsersPage() {
    if (!window.filteredUsersData || window.filteredUsersData.length === 0) {
        showNoUsersData();
        return;
    }
    
    const startIndex = (window.currentUsersPage - 1) * 10;
    const endIndex = startIndex + 10;
    const pageUsers = window.filteredUsersData.slice(startIndex, endIndex);
    
    const tbody = document.getElementById('usersTableBody');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    if (pageUsers.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="no-data">
                    <i class="fas fa-users"></i>
                    <p>لا يوجد مستخدمين</p>
                </td>
            </tr>
        `;
    } else {
        pageUsers.forEach(user => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td><input type="checkbox" class="user-checkbox" data-id="${user.id}"></td>
                <td>
                    <div class="user-cell">
                        <div class="user-avatar">
                            <img src="https://ui-avatars.com/api/?name=${encodeURIComponent(user.name || 'User')}&background=6366f1&color=fff" alt="${user.name}">
                        </div>
                        <div class="user-info">
                            <h4>${user.name || 'بدون اسم'}</h4>
                            <span class="user-id">ID: ${user.id.substring(0, 8)}</span>
                        </div>
                    </div>
                </td>
                <td>${user.phone || 'غير متوفر'}</td>
                <td><span class="status-badge ${user.status || 'active'}">${user.status === 'inactive' ? 'غير نشط' : 'نشط'}</span></td>
                <td><span class="amount">${formatCurrency(user.balance || 0)} ج.س</span></td>
                <td><span class="amount">${formatCurrency(user.totalPurchases || 0)} ج.س</span></td>
                <td>${formatDate(user.createdAt)}</td>
                <td>
                    <div class="table-actions">
                        <button class="action-btn view" onclick="viewUserDetails('${user.id}')" title="عرض"><i class="fas fa-eye"></i></button>
                        <button class="action-btn edit" onclick="editUser('${user.id}')" title="تعديل"><i class="fas fa-edit"></i></button>
                        <button class="action-btn message" onclick="messageUser('${user.id}')" title="رسالة"><i class="fas fa-envelope"></i></button>
                    </div>
                </td>
            `;
            tbody.appendChild(row);
        });
    }
    
    const totalPages = Math.ceil(window.filteredUsersData.length / 10);
    const pageInfoEl = document.getElementById('usersPageInfo');
    const tableInfoEl = document.getElementById('usersTableInfo');
    
    if (pageInfoEl) pageInfoEl.textContent = `الصفحة ${window.currentUsersPage} من ${totalPages}`;
    if (tableInfoEl) tableInfoEl.textContent = `عرض ${startIndex + 1}-${Math.min(endIndex, window.filteredUsersData.length)} من ${window.filteredUsersData.length} مستخدم`;
    
    const selectAllUsers = document.getElementById('selectAllUsers');
    if (selectAllUsers) selectAllUsers.checked = false;
}

function filterUsers() {
    if (!window.usersData) return;
    
    const searchTerm = document.getElementById('userSearch')?.value.toLowerCase() || '';
    const statusFilter = document.getElementById('userFilter')?.value || 'all';
    const balanceFilter = document.getElementById('userBalanceFilter')?.value || 'all';
    const dateFrom = document.getElementById('userDateFrom')?.value;
    const dateTo = document.getElementById('userDateTo')?.value;
    
    window.filteredUsersData = window.usersData.filter(user => {
        if (searchTerm && !(
            (user.name && user.name.toLowerCase().includes(searchTerm)) ||
            (user.phone && user.phone.includes(searchTerm)) ||
            user.id.includes(searchTerm)
        )) {
            return false;
        }
        
        if (statusFilter !== 'all' && (user.status || 'active') !== statusFilter) {
            return false;
        }
        
        if (balanceFilter !== 'all' && (user.balance || 0) < parseInt(balanceFilter)) {
            return false;
        }
        
        if (dateFrom) {
            const fromDate = new Date(dateFrom).getTime();
            if (!user.createdAt || user.createdAt < fromDate) {
                return false;
            }
        }
        
        if (dateTo) {
            const toDate = new Date(dateTo).getTime() + 86400000;
            if (!user.createdAt || user.createdAt > toDate) {
                return false;
            }
        }
        
        return true;
    });
    
    window.currentUsersPage = 1;
    displayUsersPage();
}

function prevUsersPage() {
    if (window.currentUsersPage > 1) {
        window.currentUsersPage--;
        displayUsersPage();
    }
}

function nextUsersPage() {
    const totalPages = Math.ceil(window.filteredUsersData.length / 10);
    if (window.currentUsersPage < totalPages) {
        window.currentUsersPage++;
        displayUsersPage();
    }
}

async function viewUserDetails(userId) {
    try {
        showLoading();
        
        const userSnapshot = await db.ref(`users/${userId}`).once('value');
        if (!userSnapshot.exists()) {
            hideLoading();
            showToast('المستخدم غير موجود', 'error');
            return;
        }
        
        const user = userSnapshot.val();
        
        const ordersSnapshot = await db.ref(`orders/${userId}`).once('value');
        let totalPurchases = 0;
        let ordersCount = 0;
        
        if (ordersSnapshot.exists()) {
            const orders = ordersSnapshot.val();
            ordersCount = Object.keys(orders).length;
            
            Object.values(orders).forEach(order => {
                if (order && order.amount && order.status === 'completed') {
                    totalPurchases += order.amount;
                }
            });
        }
        
        const userDetails = document.getElementById('userDetails');
        if (userDetails) {
            userDetails.innerHTML = `
                <div class="user-detail-item">
                    <label>رقم المستخدم:</label>
                    <span>${userId}</span>
                </div>
                <div class="user-detail-item">
                    <label>الاسم:</label>
                    <span>${user.name || 'بدون اسم'}</span>
                </div>
                <div class="user-detail-item">
                    <label>رقم الهاتف:</label>
                    <span>${user.phone || 'غير متوفر'}</span>
                </div>
                <div class="user-detail-item">
                    <label>الحالة:</label>
                    <span class="status-badge ${user.status || 'active'}">${user.status === 'inactive' ? 'غير نشط' : 'نشط'}</span>
                </div>
                <div class="user-detail-item">
                    <label>رصيد المحفظة:</label>
                    <span class="amount">${formatCurrency(user.balance || 0)} ج.س</span>
                </div>
                <div class="user-detail-item">
                    <label>إجمالي المشتريات:</label>
                    <span class="amount">${formatCurrency(totalPurchases)} ج.س</span>
                </div>
                <div class="user-detail-item">
                    <label>عدد الطلبات:</label>
                    <span>${ordersCount} طلب</span>
                </div>
                <div class="user-detail-item">
                    <label>تاريخ التسجيل:</label>
                    <span>${formatDate(user.createdAt)}</span>
                </div>
                ${user.lastLogin ? `
                <div class="user-detail-item">
                    <label>آخر دخول:</label>
                    <span>${formatDate(user.lastLogin)}</span>
                </div>
                ` : ''}
            `;
            
            userDetails.dataset.userId = userId;
        }
        
        showModal('userModal');
        
        hideLoading();
        
    } catch (error) {
        console.error('خطأ في عرض بيانات المستخدم:', error);
        hideLoading();
        showToast('حدث خطأ في تحميل بيانات المستخدم', 'error');
    }
}

function editUserFromModal() {
    const userId = document.getElementById('userDetails')?.dataset.userId;
    if (userId) {
        editUser(userId);
    }
}

async function editUser(userId) {
    const user = window.usersData.find(u => u.id === userId);
    if (!user) {
        showToast('المستخدم غير موجود', 'error');
        return;
    }
    
    const newName = prompt('أدخل الاسم الجديد:', user.name || '');
    if (newName === null) return;
    
    const newPhone = prompt('أدخل رقم الهاتف الجديد:', user.phone || '');
    if (newPhone === null) return;
    
    const newStatus = confirm('هل تريد تفعيل الحساب؟') ? 'active' : 'inactive';
    
    try {
        showLoading();
        
        await db.ref(`users/${userId}`).update({
            name: newName,
            phone: newPhone,
            status: newStatus,
            updatedAt: Date.now()
        });
        
        hideLoading();
        showToast('تم تحديث بيانات المستخدم بنجاح', 'success');
        
        closeModal('userModal');
        loadUsersData();
        
    } catch (error) {
        console.error('خطأ في تعديل المستخدم:', error);
        hideLoading();
        showToast('حدث خطأ أثناء التحديث', 'error');
    }
}

async function messageUser(userId) {
    try {
        const user = window.usersData.find(u => u.id === userId);
        if (!user) {
            showToast('المستخدم غير موجود', 'error');
            return;
        }
        
        const message = prompt(`أدخل الرسالة لـ ${user.name}:`, '');
        if (!message) return;
        
        showLoading();
        
        await sendNotificationToUser(userId, message, 'info');
        
        hideLoading();
        showToast('تم إرسال الرسالة بنجاح', 'success');
        
    } catch (error) {
        console.error('خطأ في إرسال الرسالة:', error);
        hideLoading();
        showToast('حدث خطأ في إرسال الرسالة', 'error');
    }
}

async function sendNotificationToUser(userId, message, type = 'info') {
    try {
        const notification = {
            message,
            type,
            senderId: currentAdmin.id,
            senderName: currentAdmin.name,
            timestamp: Date.now(),
            read: false
        };
        
        await db.ref(`notifications/${userId}`).push(notification);
        
    } catch (error) {
        console.error('خطأ في إرسال الإشعار:', error);
    }
}

function exportUsers() {
    if (!window.filteredUsersData || window.filteredUsersData.length === 0) {
        showToast('لا توجد بيانات للتصدير', 'warning');
        return;
    }
    
    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "رقم المستخدم,الاسم,رقم الهاتف,الحالة,رصيد المحفظة,إجمالي المشتريات,تاريخ التسجيل\n";
    
    window.filteredUsersData.forEach(user => {
        const row = [
            user.id,
            user.name || '',
            user.phone || '',
            user.status === 'inactive' ? 'غير نشط' : 'نشط',
            user.balance || 0,
            user.totalPurchases || 0,
            formatDate(user.createdAt)
        ].join(',');
        csvContent += row + "\n";
    });
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `users_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    showToast('تم تصدير البيانات بنجاح', 'success');
}

function showAddUserModal() {
    showModal('addUserModal');
}

function generateUserId() {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `user_${timestamp}_${random}`;
}

async function saveNewUser() {
    const name = document.getElementById('newUserName')?.value.trim();
    const phone = document.getElementById('newUserPhone')?.value.trim();
    const password = document.getElementById('newUserPassword')?.value;
    const confirmPassword = document.getElementById('newUserConfirmPassword')?.value;
    const balance = parseInt(document.getElementById('newUserBalance')?.value) || 0;
    
    if (!name || !phone || !password || !confirmPassword) {
        showToast('يرجى ملء جميع الحقول المطلوبة', 'warning');
        return;
    }
    
    if (password !== confirmPassword) {
        showToast('كلمة المرور غير متطابقة', 'error');
        return;
    }
    
    try {
        showLoading();
        
        const userId = generateUserId();
        
        const newUser = {
            name,
            phone,
            password,
            balance,
            status: 'active',
            createdAt: Date.now()
        };
        
        await db.ref(`users/${userId}`).set(newUser);
        
        hideLoading();
        showToast('تم إضافة المستخدم بنجاح', 'success');
        
        closeModal('addUserModal');
        const form = document.getElementById('addUserForm');
        if (form) form.reset();
        
        loadUsersData();
        
    } catch (error) {
        console.error('خطأ في إضافة المستخدم:', error);
        hideLoading();
        showToast('حدث خطأ أثناء إضافة المستخدم', 'error');
    }
}

// =================== قسم طلبات المحفظة ===================

async function loadBalanceOrders() {
    try {
        showLoading();
        const container = document.getElementById('balanceOrdersGrid');
        if (container) {
            container.innerHTML = '<div class="loading-orders"><div class="spinner"></div><p>جاري تحميل الطلبات...</p></div>';
        }
        
        const snapshot = await db.ref('orders').once('value');
        
        if (!snapshot.exists()) {
            showNoBalanceOrders();
            hideLoading();
            return;
        }
        
        window.balanceOrdersData = [];
        
        Object.keys(snapshot.val()).forEach(userId => {
            const userOrders = snapshot.val()[userId];
            
            if (userOrders && typeof userOrders === 'object') {
                Object.keys(userOrders).forEach(orderId => {
                    const order = userOrders[orderId];
                    
                    if (order && order.type === 'balance') {
                        window.balanceOrdersData.push({
                            id: orderId,
                            userId,
                            ...order
                        });
                    }
                });
            }
        });
        
        window.balanceOrdersData.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        
        updateOrderCounts();
        
        filterBalanceOrders('all');
        
        hideLoading();
        
    } catch (error) {
        console.error('خطأ في تحميل طلبات المحفظة:', error);
        showNoBalanceOrders();
        hideLoading();
        showToast('حدث خطأ في تحميل طلبات المحفظة', 'error');
    }
}

function showNoBalanceOrders() {
    const container = document.getElementById('balanceOrdersGrid');
    if (container) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-wallet"></i>
                <p>لا توجد طلبات شحن محفظة</p>
            </div>
        `;
    }
    
    const counts = ['allCount', 'pendingCount', 'processingCount', 'completedCount', 'cancelledCount'];
    counts.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = '0';
    });
}

function updateOrderCounts() {
    if (!window.balanceOrdersData) return;
    
    const counts = {
        all: window.balanceOrdersData.length,
        pending: 0,
        processing: 0,
        completed: 0,
        cancelled: 0
    };
    
    window.balanceOrdersData.forEach(order => {
        const status = order.status || 'pending';
        if (counts[status] !== undefined) {
            counts[status]++;
        }
    });
    
    const elements = {
        allCount: counts.all,
        pendingCount: counts.pending,
        processingCount: counts.processing,
        completedCount: counts.completed,
        cancelledCount: counts.cancelled
    };
    
    Object.entries(elements).forEach(([id, count]) => {
        const el = document.getElementById(id);
        if (el) el.textContent = count;
    });
}

function filterBalanceOrders(status = 'all') {
    if (!window.balanceOrdersData) return;
    
    let filteredOrders = window.balanceOrdersData;
    
    if (status !== 'all') {
        filteredOrders = window.balanceOrdersData.filter(order => order.status === status);
    }
    
    const searchTerm = document.getElementById('balanceSearch')?.value.toLowerCase() || '';
    if (searchTerm) {
        filteredOrders = filteredOrders.filter(order => 
            (order.id && order.id.toLowerCase().includes(searchTerm)) ||
            (order.userId && order.userId.toLowerCase().includes(searchTerm)) ||
            (order.phone && order.phone.includes(searchTerm)) ||
            (order.title && order.title.toLowerCase().includes(searchTerm))
        );
    }
    
    displayBalanceOrders(filteredOrders);
}

function displayBalanceOrders(orders) {
    const container = document.getElementById('balanceOrdersGrid');
    if (!container) return;
    
    if (orders.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-wallet"></i>
                <p>لا توجد طلبات</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = orders.map(order => {
        const timeAgo = getTimeAgo(order.createdAt);
        const userDisplay = order.userId ? order.userId.substring(0, 8) : 'مجهول';
        
        return `
            <div class="order-card" data-id="${order.id}" data-user="${order.userId}">
                <div class="order-header">
                    <h4>BAL-${order.id.substring(0, 8).toUpperCase()}</h4>
                    <span class="order-status ${order.status || 'pending'}">
                        ${getStatusText(order.status)}
                    </span>
                </div>
                <div class="order-details">
                    <div class="order-info">
                        <span><i class="fas fa-user"></i> ${userDisplay}</span>
                        <span><i class="fas fa-money-bill-wave"></i> ${formatCurrency(order.amount || 0)} ج.س</span>
                        <span><i class="fas fa-credit-card"></i> ${order.paymentMethod || 'غير محدد'}</span>
                    </div>
                    <div class="order-time">
                        <i class="far fa-clock"></i> ${timeAgo}
                    </div>
                </div>
                <div class="order-actions">
                    <button class="btn-sm btn-primary" onclick="viewOrderDetails('${order.userId}', '${order.id}')">
                        <i class="fas fa-eye"></i> تفاصيل
                    </button>
                    ${order.status === 'pending' ? `
                    <button class="btn-sm btn-success" onclick="processBalanceOrder('${order.userId}', '${order.id}')">
                        <i class="fas fa-check"></i> معالجة
                    </button>
                    ` : ''}
                    ${order.status === 'pending' ? `
                    <button class="btn-sm btn-danger" onclick="cancelBalanceOrder('${order.userId}', '${order.id}')">
                        <i class="fas fa-times"></i> إلغاء
                    </button>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
}

async function viewOrderDetails(userId, orderId) {
    try {
        showLoading();
        
        const snapshot = await db.ref(`orders/${userId}/${orderId}`).once('value');
        
        if (!snapshot.exists()) {
            hideLoading();
            showToast('الطلب غير موجود', 'error');
            return;
        }
        
        const order = snapshot.val();
        const userSnapshot = await db.ref(`users/${userId}`).once('value');
        const user = userSnapshot.exists() ? userSnapshot.val() : null;
        
        const orderDetails = document.getElementById('orderDetails');
        if (orderDetails) {
            orderDetails.innerHTML = `
                <div class="order-detail-item">
                    <label>رقم الطلب:</label>
                    <span>${orderId}</span>
                </div>
                <div class="order-detail-item">
                    <label>المستخدم:</label>
                    <span>${user ? user.name : 'مجهول'} (${userId.substring(0, 8)})</span>
                </div>
                <div class="order-detail-item">
                    <label>رقم الهاتف:</label>
                    <span>${user ? user.phone : 'غير متوفر'}</span>
                </div>
                <div class="order-detail-item">
                    <label>نوع الطلب:</label>
                    <span>${order.type === 'balance' ? 'شحن محفظة' : 'شحن لعبة'}</span>
                </div>
                <div class="order-detail-item">
                    <label>المبلغ:</label>
                    <span class="amount">${formatCurrency(order.amount || 0)} ج.س</span>
                </div>
                ${order.paymentMethod ? `
                <div class="order-detail-item">
                    <label>طريقة الدفع:</label>
                    <span>${order.paymentMethod}</span>
                </div>
                ` : ''}
                ${order.playerInfo ? `
                <div class="order-detail-item">
                    <label>معلومات اللاعب:</label>
                    <span>${order.playerInfo}</span>
                </div>
                ` : ''}
                <div class="order-detail-item">
                    <label>الحالة:</label>
                    <span class="status-badge ${order.status || 'pending'}">${getStatusText(order.status)}</span>
                </div>
                <div class="order-detail-item">
                    <label>تاريخ الطلب:</label>
                    <span>${formatDate(order.createdAt)}</span>
                </div>
            `;
            
            orderDetails.dataset.orderId = orderId;
            orderDetails.dataset.userId = userId;
        }
        
        const processBtn = document.getElementById('processOrderBtn');
        if (processBtn) {
            if (order.status === 'pending') {
                processBtn.style.display = 'inline-flex';
                processBtn.setAttribute('onclick', `processBalanceOrder('${userId}', '${orderId}')`);
                processBtn.innerHTML = '<i class="fas fa-check"></i> معالجة الطلب';
            } else {
                processBtn.style.display = 'none';
            }
        }
        
        showModal('orderModal');
        
        hideLoading();
        
    } catch (error) {
        console.error('خطأ في عرض تفاصيل الطلب:', error);
        hideLoading();
        showToast('حدث خطأ في تحميل تفاصيل الطلب', 'error');
    }
}

function processSelectedOrder() {
    const orderDetails = document.getElementById('orderDetails');
    if (!orderDetails) return;
    
    const orderId = orderDetails.dataset.orderId;
    const userId = orderDetails.dataset.userId;
    
    if (orderId && userId) {
        processBalanceOrder(userId, orderId);
    }
}

async function processBalanceOrder(userId, orderId) {
    if (!confirm('هل تريد معالجة هذا الطلب؟')) return;
    
    try {
        showLoading();
        
        const orderSnapshot = await db.ref(`orders/${userId}/${orderId}`).once('value');
        const order = orderSnapshot.val();
        
        if (!order) {
            hideLoading();
            showToast('الطلب غير موجود', 'error');
            return;
        }
        
        await db.ref(`orders/${userId}/${orderId}`).update({
            status: 'completed',
            processedAt: Date.now(),
            processedBy: currentAdmin.id
        });
        
        if (order.amount) {
            const userSnapshot = await db.ref(`users/${userId}`).once('value');
            const user = userSnapshot.val();
            if (user) {
                const newBalance = (user.balance || 0) + order.amount;
                
                await db.ref(`users/${userId}`).update({
                    balance: newBalance
                });
            }
        }
        
        await sendNotificationToUser(userId, 'تم معالجة طلب شحن محفظتك بنجاح', 'success');
        
        hideLoading();
        showToast('تم معالجة الطلب بنجاح', 'success');
        
        closeModal('orderModal');
        loadDashboardData();
        loadBalanceOrders();
        
    } catch (error) {
        console.error('خطأ في معالجة الطلب:', error);
        hideLoading();
        showToast('حدث خطأ أثناء معالجة الطلب', 'error');
    }
}

async function cancelBalanceOrder(userId, orderId) {
    if (!confirm('هل تريد إلغاء هذا الطلب؟')) return;
    
    try {
        showLoading();
        
        await db.ref(`orders/${userId}/${orderId}`).update({
            status: 'cancelled',
            cancelledAt: Date.now(),
            cancelledBy: currentAdmin.id
        });
        
        await sendNotificationToUser(userId, 'تم إلغاء طلب شحن المحفظة الخاص بك', 'warning');
        
        hideLoading();
        showToast('تم إلغاء الطلب بنجاح', 'success');
        
        loadDashboardData();
        loadBalanceOrders();
        
    } catch (error) {
        console.error('خطأ في إلغاء الطلب:', error);
        hideLoading();
        showToast('حدث خطأ أثناء إلغاء الطلب', 'error');
    }
}

function refreshBalanceOrders() {
    loadBalanceOrders();
}

// =================== قسم طلبات الألعاب ===================

async function loadGameOrders() {
    try {
        showLoading();
        const loadingDiv = document.getElementById('gameOrdersLoading');
        const table = document.getElementById('gameOrdersTable');
        
        if (loadingDiv) loadingDiv.style.display = 'flex';
        if (table) table.style.display = 'none';
        
        const snapshot = await db.ref('orders').once('value');
        
        if (!snapshot.exists()) {
            showNoGameOrders();
            hideLoading();
            return;
        }
        
        window.gameOrdersData = [];
        
        Object.keys(snapshot.val()).forEach(userId => {
            const userOrders = snapshot.val()[userId];
            
            if (userOrders && typeof userOrders === 'object') {
                Object.keys(userOrders).forEach(orderId => {
                    const order = userOrders[orderId];
                    
                    if (order && (order.type === 'game' || order.orderType === 'game')) {
                        window.gameOrdersData.push({
                            id: orderId,
                            userId,
                            ...order
                        });
                    }
                });
            }
        });
        
        console.log('تم العثور على', window.gameOrdersData.length, 'طلب ألعاب');
        
        window.gameOrdersData.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        
        updateGameOrderCounts();
        
        window.currentGameOrdersPage = 1;
        displayGameOrdersPage();
        
        if (loadingDiv) loadingDiv.style.display = 'none';
        if (table) table.style.display = 'table';
        hideLoading();
        
    } catch (error) {
        console.error('خطأ في تحميل طلبات الألعاب:', error);
        showNoGameOrders();
        hideLoading();
        showToast('حدث خطأ في تحميل طلبات الألعاب', 'error');
    }
}

function showNoGameOrders() {
    const tbody = document.getElementById('gameOrdersTableBody');
    const loading = document.getElementById('gameOrdersLoading');
    const table = document.getElementById('gameOrdersTable');
    
    if (loading) loading.style.display = 'none';
    if (tbody) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="no-data">
                    <i class="fas fa-gamepad"></i>
                    <p>لا توجد طلبات شحن ألعاب</p>
                </td>
            </tr>
        `;
    }
    if (table) table.style.display = 'table';
    
    const counts = ['gameAllCount', 'gamePendingCount', 'gameProcessingCount', 'gameCompletedCount'];
    counts.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = '0';
    });
}

function updateGameOrderCounts() {
    if (!window.gameOrdersData) return;
    
    const counts = {
        all: window.gameOrdersData.length,
        pending: 0,
        processing: 0,
        completed: 0
    };
    
    window.gameOrdersData.forEach(order => {
        const status = order.status || 'pending';
        if (status === 'pending') {
            counts.pending++;
        } else if (status === 'processing') {
            counts.processing++;
        } else if (status === 'completed') {
            counts.completed++;
        }
    });
    
    const elements = {
        gameAllCount: counts.all,
        gamePendingCount: counts.pending,
        gameProcessingCount: counts.processing,
        gameCompletedCount: counts.completed
    };
    
    Object.entries(elements).forEach(([id, count]) => {
        const el = document.getElementById(id);
        if (el) el.textContent = count;
    });
}

function displayGameOrdersPage() {
    if (!window.gameOrdersData || window.gameOrdersData.length === 0) {
        showNoGameOrders();
        return;
    }
    
    const startIndex = (window.currentGameOrdersPage - 1) * 10;
    const endIndex = startIndex + 10;
    const pageOrders = window.gameOrdersData.slice(startIndex, endIndex);
    
    const tbody = document.getElementById('gameOrdersTableBody');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    if (pageOrders.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="no-data">
                    <i class="fas fa-gamepad"></i>
                    <p>لا توجد طلبات</p>
                </td>
            </tr>
        `;
    } else {
        pageOrders.forEach(order => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>GAME-${order.id.substring(0, 8).toUpperCase()}</td>
                <td>${order.gameName || 'لعبة غير معروفة'}</td>
                <td>${order.offerName || 'باقة غير معروفة'}</td>
                <td>${order.userId ? order.userId.substring(0, 8) : 'مجهول'}</td>
                <td><span class="amount">${formatCurrency(order.amount || 0)} ج.س</span></td>
                <td><span class="status-badge ${order.status || 'pending'}">${getStatusText(order.status)}</span></td>
                <td>${formatDate(order.createdAt)}</td>
                <td>
                    <div class="table-actions">
                        <button class="action-btn view" onclick="viewGameOrder('${order.userId}', '${order.id}')" title="عرض"><i class="fas fa-eye"></i></button>
                        ${order.status === 'pending' ? `
                        <button class="action-btn success" onclick="processGameOrder('${order.userId}', '${order.id}')" title="معالجة"><i class="fas fa-check"></i></button>
                        ` : ''}
                    </div>
                </td>
            `;
            tbody.appendChild(row);
        });
    }
    
    const totalPages = Math.ceil(window.gameOrdersData.length / 10);
    const pageInfoEl = document.getElementById('gameOrdersPageInfo');
    const tableInfoEl = document.getElementById('gameOrdersTableInfo');
    
    if (pageInfoEl) pageInfoEl.textContent = `الصفحة ${window.currentGameOrdersPage} من ${totalPages}`;
    if (tableInfoEl) tableInfoEl.textContent = `عرض ${startIndex + 1}-${Math.min(endIndex, window.gameOrdersData.length)} من ${window.gameOrdersData.length} طلب`;
}

function prevGameOrdersPage() {
    if (window.currentGameOrdersPage > 1) {
        window.currentGameOrdersPage--;
        displayGameOrdersPage();
    }
}

function nextGameOrdersPage() {
    const totalPages = Math.ceil(window.gameOrdersData.length / 10);
    if (window.currentGameOrdersPage < totalPages) {
        window.currentGameOrdersPage++;
        displayGameOrdersPage();
    }
}

async function viewGameOrder(userId, orderId) {
    try {
        showLoading();
        
        const snapshot = await db.ref(`orders/${userId}/${orderId}`).once('value');
        
        if (!snapshot.exists()) {
            hideLoading();
            showToast('الطلب غير موجود', 'error');
            return;
        }
        
        const order = snapshot.val();
        const userSnapshot = await db.ref(`users/${userId}`).once('value');
        const user = userSnapshot.exists() ? userSnapshot.val() : null;
        
        const orderDetails = document.getElementById('orderDetails');
        if (orderDetails) {
            orderDetails.innerHTML = `
                <div class="order-detail-item">
                    <label>رقم الطلب:</label>
                    <span>${orderId}</span>
                </div>
                <div class="order-detail-item">
                    <label>المستخدم:</label>
                    <span>${user ? user.name : 'مجهول'} (${userId.substring(0, 8)})</span>
                </div>
                <div class="order-detail-item">
                    <label>رقم الهاتف:</label>
                    <span>${user ? user.phone : 'غير متوفر'}</span>
                </div>
                <div class="order-detail-item">
                    <label>نوع الطلب:</label>
                    <span>${order.type === 'balance' ? 'شحن محفظة' : 'شحن لعبة'}</span>
                </div>
                <div class="order-detail-item">
                    <label>المبلغ:</label>
                    <span class="amount">${formatCurrency(order.amount || 0)} ج.س</span>
                </div>
                ${order.playerInfo ? `
                <div class="order-detail-item">
                    <label>معلومات اللاعب:</label>
                    <span>${order.playerInfo}</span>
                </div>
                ` : ''}
                <div class="order-detail-item">
                    <label>الحالة:</label>
                    <span class="status-badge ${order.status || 'pending'}">${getStatusText(order.status)}</span>
                </div>
                <div class="order-detail-item">
                    <label>تاريخ الطلب:</label>
                    <span>${formatDate(order.createdAt)}</span>
                </div>
            `;
        }
        
        const processBtn = document.getElementById('processOrderBtn');
        if (processBtn) {
            if (order.status === 'pending') {
                processBtn.style.display = 'inline-flex';
                processBtn.setAttribute('onclick', `processGameOrder('${userId}', '${orderId}')`);
                processBtn.innerHTML = '<i class="fas fa-check"></i> معالجة الطلب';
            } else {
                processBtn.style.display = 'none';
            }
        }
        
        if (orderDetails) {
            orderDetails.dataset.orderId = orderId;
            orderDetails.dataset.userId = userId;
        }
        
        showModal('orderModal');
        
        hideLoading();
        
    } catch (error) {
        console.error('خطأ في عرض الطلب:', error);
        hideLoading();
        showToast('حدث خطأ في تحميل تفاصيل الطلب', 'error');
    }
}

async function processGameOrder(userId, orderId) {
    if (!confirm('هل تريد معالجة هذا الطلب؟')) return;
    
    try {
        showLoading();
        
        const orderSnapshot = await db.ref(`orders/${userId}/${orderId}`).once('value');
        const order = orderSnapshot.val();
        
        if (!order) {
            hideLoading();
            showToast('الطلب غير موجود', 'error');
            return;
        }
        
        await db.ref(`orders/${userId}/${orderId}`).update({
            status: 'completed',
            processedAt: Date.now(),
            processedBy: currentAdmin.id
        });
        
        await sendNotificationToUser(userId, 'تم معالجة طلب شحن اللعبة الخاص بك بنجاح', 'success');
        
        hideLoading();
        showToast('تم معالجة الطلب بنجاح', 'success');
        
        closeModal('orderModal');
        loadDashboardData();
        loadGameOrders();
        
    } catch (error) {
        console.error('خطأ في معالجة الطلب:', error);
        hideLoading();
        showToast('حدث خطأ أثناء معالجة الطلب', 'error');
    }
}

function filterGameOrders(status = 'all') {
    if (!window.gameOrdersData) return;
    
    let filteredOrders = window.gameOrdersData;
    
    if (status !== 'all') {
        filteredOrders = window.gameOrdersData.filter(order => order.status === status);
    }
    
    const searchTerm = document.getElementById('gameOrdersSearch')?.value.toLowerCase() || '';
    if (searchTerm) {
        filteredOrders = filteredOrders.filter(order => 
            (order.id && order.id.toLowerCase().includes(searchTerm)) ||
            (order.userId && order.userId.toLowerCase().includes(searchTerm)) ||
            (order.gameName && order.gameName.toLowerCase().includes(searchTerm)) ||
            (order.offerName && order.offerName.toLowerCase().includes(searchTerm))
        );
    }
    
    const dateFilter = document.getElementById('gameOrdersFilter')?.value || 'all';
    if (dateFilter !== 'all') {
        const now = new Date();
        let startDate = new Date();
        
        switch(dateFilter) {
            case 'today':
                startDate.setHours(0, 0, 0, 0);
                break;
            case 'week':
                startDate.setDate(now.getDate() - 7);
                break;
            case 'month':
                startDate.setMonth(now.getMonth() - 1);
                break;
        }
        
        const startTimestamp = startDate.getTime();
        filteredOrders = filteredOrders.filter(order => 
            order.createdAt && order.createdAt >= startTimestamp
        );
    }
    
    const startIndex = (window.currentGameOrdersPage - 1) * 10;
    const endIndex = startIndex + 10;
    const pageOrders = filteredOrders.slice(startIndex, endIndex);
    
    const tbody = document.getElementById('gameOrdersTableBody');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    if (pageOrders.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="no-data">
                    <i class="fas fa-gamepad"></i>
                    <p>لا توجد طلبات</p>
                </td>
            </tr>
        `;
    } else {
        pageOrders.forEach(order => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>GAME-${order.id.substring(0, 8).toUpperCase()}</td>
                <td>${order.gameName || 'لعبة غير معروفة'}</td>
                <td>${order.offerName || 'باقة غير معروفة'}</td>
                <td>${order.userId ? order.userId.substring(0, 8) : 'مجهول'}</td>
                <td><span class="amount">${formatCurrency(order.amount || 0)} ج.س</span></td>
                <td><span class="status-badge ${order.status || 'pending'}">${getStatusText(order.status)}</span></td>
                <td>${formatDate(order.createdAt)}</td>
                <td>
                    <div class="table-actions">
                        <button class="action-btn view" onclick="viewGameOrder('${order.userId}', '${order.id}')" title="عرض"><i class="fas fa-eye"></i></button>
                        ${order.status === 'pending' ? `
                        <button class="action-btn success" onclick="processGameOrder('${order.userId}', '${order.id}')" title="معالجة"><i class="fas fa-check"></i></button>
                        ` : ''}
                    </div>
                </td>
            `;
            tbody.appendChild(row);
        });
    }
}

// =================== قسم المنتجات ===================

async function loadProducts() {
    try {
        showLoading();
        const container = document.getElementById('productsGrid');
        if (container) {
            container.innerHTML = '<div class="loading-products"><div class="spinner"></div><p>جاري تحميل المنتجات...</p></div>';
        }
        
        const snapshot = await db.ref('games').once('value');
        
        if (!snapshot.exists()) {
            // إذا لم توجد ألعاب، أنشئ ألعاباً افتراضية
            await createDefaultGames();
            const newSnapshot = await db.ref('games').once('value');
            window.productsData = Object.entries(newSnapshot.val()).map(([id, game]) => ({
                id,
                ...game
            }));
        } else {
            window.productsData = Object.entries(snapshot.val()).map(([id, game]) => ({
                id,
                ...game
            }));
        }
        
        filterProducts();
        
        hideLoading();
        
    } catch (error) {
        console.error('خطأ في تحميل المنتجات:', error);
        showNoProducts();
        hideLoading();
        showToast('حدث خطأ في تحميل المنتجات', 'error');
    }
}

async function createDefaultGames() {
    const defaultGames = [
        {
            name: 'PUBG Mobile',
            icon: '🔫',
            category: 'popular',
            description: 'لعبة البقاء على قيد الحياة الأشهر عالمياً',
            color: 'from-orange-500 to-red-500',
            offers: [
                { id: '1', name: '60 UC', price: 500 },
                { id: '2', name: '325 UC', price: 2500 },
                { id: '3', name: '660 UC', price: 5000 },
                { id: '4', name: '1800 UC', price: 12500 },
                { id: '5', name: '3850 UC', price: 25000 }
            ],
            createdAt: Date.now(),
            status: 'active'
        },
        {
            name: 'Free Fire',
            icon: '🔥',
            category: 'popular',
            description: 'لعبة البقاء على قيد الحياة للهواتف المحمولة',
            color: 'from-red-500 to-pink-500',
            offers: [
                { id: '1', name: '100 جوهرة', price: 300 },
                { id: '2', name: '310 جوهرة', price: 900 },
                { id: '3', name: '520 جوهرة', price: 1500 },
                { id: '4', name: '1060 جوهرة', price: 3000 },
                { id: '5', name: '2180 جوهرة', price: 6000 }
            ],
            createdAt: Date.now(),
            status: 'active'
        },
        {
            name: 'Mobile Legends',
            icon: '⚔️',
            category: 'popular',
            description: 'لعبة MOBA شهيرة للهواتف المحمولة',
            color: 'from-blue-500 to-purple-500',
            offers: [
                { id: '1', name: '86 جوهرة', price: 500 },
                { id: '2', name: '172 جوهرة', price: 1000 },
                { id: '3', name: '257 جوهرة', price: 1500 },
                { id: '4', name: '706 جوهرة', price: 4000 },
                { id: '5', name: '2195 جوهرة', price: 12000 }
            ],
            createdAt: Date.now(),
            status: 'active'
        },
        {
            name: 'Clash of Clans',
            icon: '🏰',
            category: 'new',
            description: 'لعبة استراتيجية بناء القرى',
            color: 'from-yellow-500 to-orange-500',
            offers: [
                { id: '1', name: '500 جوهرة', price: 700 },
                { id: '2', name: '1200 جوهرة', price: 1500 },
                { id: '3', name: '2500 جوهرة', price: 3000 },
                { id: '4', name: '6500 جوهرة', price: 7000 },
                { id: '5', name: '14000 جوهرة', price: 14000 }
            ],
            createdAt: Date.now(),
            status: 'active'
        }
    ];
    
    for (const game of defaultGames) {
        await db.ref('games').push(game);
    }
    
    showToast('تم إنشاء الألعاب الافتراضية بنجاح', 'success');
}

function filterProducts() {
    if (!window.productsData) return;
    
    const searchTerm = document.getElementById('productSearch')?.value.toLowerCase() || '';
    const category = document.getElementById('productCategory')?.value || 'all';
    
    let filteredProducts = window.productsData;
    
    if (searchTerm) {
        filteredProducts = filteredProducts.filter(product => 
            (product.name && product.name.toLowerCase().includes(searchTerm)) ||
            (product.description && product.description.toLowerCase().includes(searchTerm))
        );
    }
    
    if (category !== 'all') {
        filteredProducts = filteredProducts.filter(product => 
            product.category === category
        );
    }
    
    displayProducts(filteredProducts);
}

function displayProducts(products) {
    const container = document.getElementById('productsGrid');
    if (!container) return;
    
    if (products.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-box"></i>
                <p>لا توجد ألعاب</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = products.map(product => {
        const gameColors = {
            'PUBG Mobile': 'from-orange-500 to-red-500',
            'Free Fire': 'from-red-500 to-pink-500',
            'Mobile Legends': 'from-blue-500 to-purple-500',
            'Clash of Clans': 'from-yellow-500 to-orange-500',
            'Genshin Impact': 'from-indigo-500 to-purple-500',
            'Fortnite': 'from-purple-500 to-pink-500',
            'Roblox': 'from-red-500 to-orange-500',
            'Call of Duty Mobile': 'from-gray-600 to-gray-800'
        };
        
        const color = gameColors[product.name] || 'from-indigo-500 to-purple-500';
        
        return `
            <div class="product-card">
                <div class="product-icon" style="background: linear-gradient(135deg, ${color});">
                    ${product.icon || '🎮'}
                </div>
                <div class="product-info">
                    <h4>${product.name || 'لعبة'}</h4>
                    <p>${product.description || 'لعبة ممتعة'}</p>
                </div>
                <div class="product-offers">
                    ${(product.offers || []).slice(0, 3).map(offer => `
                        <div class="offer-item">
                            <span class="offer-name">${offer.name || 'عرض'}</span>
                            <span class="offer-price">${formatCurrency(offer.price || 0)} ج.س</span>
                        </div>
                    `).join('')}
                    ${(product.offers || []).length > 3 ? `
                        <div class="offer-item">
                            <span class="offer-name">و ${(product.offers || []).length - 3} عروض أخرى</span>
                        </div>
                    ` : ''}
                </div>
                <div class="product-actions">
                    <button class="btn-sm btn-primary" onclick="editProduct('${product.id}')">
                        <i class="fas fa-edit"></i> تعديل
                    </button>
                    <button class="btn-sm btn-danger" onclick="deleteProduct('${product.id}')">
                        <i class="fas fa-trash"></i> حذف
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

function showAddProductModal() {
    showModal('addProductModal');
}

function addOffer() {
    const container = document.getElementById('offersContainer');
    if (!container) return;
    
    const offerItem = document.createElement('div');
    offerItem.className = 'offer-item';
    offerItem.innerHTML = `
        <input type="text" placeholder="اسم العرض" class="offer-name">
        <input type="number" placeholder="السعر (ج.س)" class="offer-price">
        <button type="button" class="remove-offer" onclick="removeOffer(this)"><i class="fas fa-trash"></i></button>
    `;
    container.appendChild(offerItem);
}

function removeOffer(button) {
    const offerItem = button.closest('.offer-item');
    if (offerItem) {
        offerItem.remove();
    }
}

async function saveProduct() {
    const name = document.getElementById('gameName')?.value.trim();
    const icon = document.getElementById('gameIcon')?.value.trim();
    const category = document.getElementById('gameCategory')?.value;
    const description = document.getElementById('gameDescription')?.value.trim();
    
    if (!name || !icon || !category) {
        showToast('يرجى ملء الحقول المطلوبة', 'warning');
        return;
    }
    
    const offers = [];
    const offerItems = document.querySelectorAll('.offer-item');
    offerItems.forEach(item => {
        const name = item.querySelector('.offer-name')?.value;
        const price = item.querySelector('.offer-price')?.value;
        
        if (name && price) {
            offers.push({
                name,
                price: parseInt(price)
            });
        }
    });
    
    if (offers.length === 0) {
        showToast('يرجى إضافة عرض واحد على الأقل', 'warning');
        return;
    }
    
    try {
        showLoading();
        
        const product = {
            name,
            icon,
            category,
            description: description || '',
            offers,
            createdAt: Date.now(),
            updatedAt: Date.now()
        };
        
        await db.ref('games').push(product);
        
        hideLoading();
        showToast('تم إضافة اللعبة بنجاح', 'success');
        
        closeModal('addProductModal');
        const form = document.getElementById('addProductForm');
        if (form) form.reset();
        
        const offersContainer = document.getElementById('offersContainer');
        if (offersContainer) {
            offersContainer.innerHTML = `
                <div class="offer-item">
                    <input type="text" placeholder="اسم العرض" class="offer-name">
                    <input type="number" placeholder="السعر (ج.س)" class="offer-price">
                    <button type="button" class="remove-offer" onclick="removeOffer(this)"><i class="fas fa-trash"></i></button>
                </div>
            `;
        }
        
        loadProducts();
        
    } catch (error) {
        console.error('خطأ في حفظ المنتج:', error);
        hideLoading();
        showToast('حدث خطأ أثناء إضافة اللعبة', 'error');
    }
}

async function editProduct(productId) {
    try {
        showLoading();
        
        const snapshot = await db.ref(`games/${productId}`).once('value');
        if (!snapshot.exists()) {
            hideLoading();
            showToast('اللعبة غير موجودة', 'error');
            return;
        }
        
        const product = snapshot.val();
        
        // تعبئة النموذج
        document.getElementById('gameName').value = product.name || '';
        document.getElementById('gameIcon').value = product.icon || '🎮';
        document.getElementById('gameCategory').value = product.category || 'popular';
        document.getElementById('gameColor').value = product.color || '#6366f1';
        document.getElementById('gameDescription').value = product.description || '';
        
        // إعادة تعيين حاوية العروض
        const offersContainer = document.getElementById('offersContainer');
        offersContainer.innerHTML = '';
        
        // تحميل العروض الحالية
        if (product.offers && Array.isArray(product.offers) && product.offers.length > 0) {
            product.offers.forEach(offer => {
                const offerItem = document.createElement('div');
                offerItem.className = 'offer-item';
                offerItem.innerHTML = `
                    <input type="text" placeholder="اسم العرض" class="offer-name" value="${offer.name || ''}">
                    <input type="number" placeholder="السعر (ج.س)" class="offer-price" value="${offer.price || ''}">
                    <button type="button" class="remove-offer" onclick="removeOfferFromForm(this)">
                        <i class="fas fa-trash"></i>
                    </button>
                `;
                offersContainer.appendChild(offerItem);
            });
        } else {
            // إضافة عرض افتراضي
            const offerItem = document.createElement('div');
            offerItem.className = 'offer-item';
            offerItem.innerHTML = `
                <input type="text" placeholder="اسم العرض" class="offer-name" value="">
                <input type="number" placeholder="السعر (ج.س)" class="offer-price" value="">
                <button type="button" class="remove-offer" onclick="removeOfferFromForm(this)">
                    <i class="fas fa-trash"></i>
                </button>
            `;
            offersContainer.appendChild(offerItem);
        }
        
        // تغيير النموذج لوضع التعديل
        const modal = document.getElementById('addProductModal');
        const header = modal.querySelector('.modal-header h3');
        const saveBtn = modal.querySelector('.modal-footer .btn-primary');
        
        if (header) {
            header.innerHTML = '<i class="fas fa-edit"></i> تعديل اللعبة';
        }
        
        if (saveBtn) {
            saveBtn.innerHTML = '<i class="fas fa-save"></i> حفظ التعديلات';
            saveBtn.setAttribute('onclick', `updateProduct('${productId}')`);
        }
        
        // تخزين ID المنتج للتعديل
        modal.dataset.editProductId = productId;
        
        // فتح النافذة المنبثقة
        showModal('addProductModal');
        
        hideLoading();
        
    } catch (error) {
        console.error('خطأ في تحميل بيانات المنتج:', error);
        hideLoading();
        showToast('حدث خطأ في تحميل بيانات المنتج', 'error');
    }
}
async function updateProduct(productId) {
    const name = document.getElementById('gameName')?.value.trim();
    const icon = document.getElementById('gameIcon')?.value.trim();
    const category = document.getElementById('gameCategory')?.value;
    const description = document.getElementById('gameDescription')?.value.trim();
    
    if (!name || !icon || !category) {
        showToast('يرجى ملء الحقول المطلوبة', 'warning');
        return;
    }
    
    // جمع بيانات العروض من النموذج
    const offers = [];
    const offerItems = document.querySelectorAll('#offersContainer .offer-item');
    
    offerItems.forEach((item, index) => {
        const offerName = item.querySelector('.offer-name')?.value.trim();
        const offerPrice = item.querySelector('.offer-price')?.value;
        
        if (offerName && offerPrice && !isNaN(offerPrice) && parseInt(offerPrice) > 0) {
            offers.push({
                id: `offer_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 9)}`,
                name: offerName,
                price: parseInt(offerPrice)
            });
        }
    });
    
    if (offers.length === 0) {
        showToast('يرجى إضافة عرض واحد على الأقل', 'warning');
        return;
    }
    
    try {
        showLoading();
        
        const updates = {
            name,
            icon,
            category,
            description: description || '',
            offers: offers, // هذا سيحل محل العروض القديمة تماماً
            updatedAt: Date.now()
        };
        
        // تحديث البيانات في Firebase (سيحذف العروض القديمة تلقائياً)
        await db.ref(`games/${productId}`).update(updates);
        
        hideLoading();
        showToast('تم تحديث اللعبة بنجاح', 'success');
        
        // إغلاق النافذة وإعادة تعيين النموذج
        closeModal('addProductModal');
        resetProductForm();
        
        // تحديث قائمة المنتجات
        loadProducts();
        
    } catch (error) {
        console.error('خطأ في تحديث المنتج:', error);
        hideLoading();
        showToast('حدث خطأ أثناء تحديث اللعبة', 'error');
    }
}
function removeOfferFromForm(button) {
    const offerItem = button.closest('.offer-item');
    if (offerItem) {
        offerItem.remove();
        
        // إذا لم يعد هناك عروض، أضف واحداً افتراضياً
        const offersContainer = document.getElementById('offersContainer');
        const remainingOffers = offersContainer.querySelectorAll('.offer-item');
        
        if (remainingOffers.length === 0) {
            const newOffer = document.createElement('div');
            newOffer.className = 'offer-item';
            newOffer.innerHTML = `
                <input type="text" placeholder="اسم العرض" class="offer-name">
                <input type="number" placeholder="السعر (ج.س)" class="offer-price">
                <button type="button" class="remove-offer" onclick="removeOfferFromForm(this)">
                    <i class="fas fa-trash"></i>
                </button>
            `;
            offersContainer.appendChild(newOffer);
        }
    }
}
async function deleteProduct(productId) {
    if (!confirm('هل أنت متأكد من حذف هذه اللعبة؟')) return;
    
    try {
        showLoading();
        
        await db.ref(`games/${productId}`).remove();
        
        hideLoading();
        showToast('تم حذف اللعبة بنجاح', 'success');
        
        loadProducts();
        
    } catch (error) {
        console.error('خطأ في حذف المنتج:', error);
        hideLoading();
        showToast('حدث خطأ أثناء حذف اللعبة', 'error');
    }
}

function refreshProducts() {
    loadProducts();
}

// =================== قسم الإشعارات ===================

async function loadAllNotifications() {
    try {
        showLoading();
        const container = document.getElementById('notificationsList');
        if (container) {
            container.innerHTML = '<div class="loading-notifications"><div class="spinner"></div><p>جاري تحميل الإشعارات...</p></div>';
        }
        
        const snapshot = await db.ref('notifications').once('value');
        
        if (!snapshot.exists()) {
            showNoNotifications();
            hideLoading();
            return;
        }
        
        window.notificationsData = [];
        
        Object.keys(snapshot.val()).forEach(userId => {
            const userNotifications = snapshot.val()[userId];
            
            if (userNotifications && typeof userNotifications === 'object') {
                Object.keys(userNotifications).forEach(notificationId => {
                    const notification = userNotifications[notificationId];
                    if (notification) {
                        window.notificationsData.push({
                            id: notificationId,
                            userId,
                            ...notification
                        });
                    }
                });
            }
        });
        
        window.notificationsData.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        
        filterNotifications('all');
        
        hideLoading();
        
    } catch (error) {
        console.error('خطأ في تحميل الإشعارات:', error);
        showNoNotifications();
        hideLoading();
        showToast('حدث خطأ في تحميل الإشعارات', 'error');
    }
}

function showNoNotifications() {
    const container = document.getElementById('notificationsList');
    if (container) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-bell-slash"></i>
                <p>لا توجد إشعارات</p>
            </div>
        `;
    }
}

function filterNotifications(type) {
    if (!window.notificationsData) return;
    
    let filteredNotifications = window.notificationsData;
    
    if (type !== 'all') {
        filteredNotifications = window.notificationsData.filter(notification => notification.type === type);
    }
    
    displayNotifications(filteredNotifications);
}

function displayNotifications(notifications) {
    const container = document.getElementById('notificationsList');
    if (!container) return;
    
    if (notifications.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-bell-slash"></i>
                <p>لا توجد إشعارات</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = notifications.map(notification => {
        const timeAgo = getTimeAgo(notification.timestamp);
        
        return `
            <div class="notification-item ${notification.read ? '' : 'unread'}">
                <div class="notification-icon ${notification.type || 'info'}">
                    <i class="fas fa-${getNotificationIcon(notification.type)}"></i>
                </div>
                <div class="notification-content">
                    <h4>${notification.senderName || 'النظام'}</h4>
                    <p>${notification.message}</p>
                    <span class="notification-time">${timeAgo}</span>
                </div>
            </div>
        `;
    }).join('');
}

function getNotificationIcon(type) {
    switch(type) {
        case 'success': return 'check-circle';
        case 'warning': return 'exclamation-triangle';
        case 'error': return 'exclamation-circle';
        case 'promotion': return 'gift';
        default: return 'info-circle';
    }
}

function showSendNotificationModal() {
    showModal('sendNotificationModal');
}

function toggleNotificationType() {
    const type = document.getElementById('notificationType')?.value;
    const specificUserGroup = document.getElementById('specificUserGroup');
    
    if (specificUserGroup) {
        if (type === 'specific') {
            specificUserGroup.style.display = 'block';
        } else {
            specificUserGroup.style.display = 'none';
        }
    }
}

async function sendNotification() {
    const type = document.getElementById('notificationType')?.value;
    const title = document.getElementById('notificationTitle')?.value.trim();
    const message = document.getElementById('notificationMessage')?.value.trim();
    const category = document.getElementById('notificationCategory')?.value;
    const showSender = document.getElementById('showSenderName')?.checked;
    const specificUserId = document.getElementById('specificUserId')?.value.trim();
    
    if (!title || !message) {
        showToast('يرجى ملء العنوان والرسالة', 'warning');
        return;
    }
    
    if (type === 'specific' && !specificUserId) {
        showToast('يرجى إدخال رقم المستخدم', 'warning');
        return;
    }
    
    try {
        showLoading();
        
        const notification = {
            message: title + '\n' + message,
            type: category || 'info',
            senderId: currentAdmin.id,
            senderName: showSender ? currentAdmin.name : 'النظام',
            timestamp: Date.now(),
            read: false
        };
        
        if (type === 'all') {
            const usersSnapshot = await db.ref('users').once('value');
            if (usersSnapshot.exists()) {
                const users = usersSnapshot.val();
                const promises = Object.keys(users).map(userId => 
                    db.ref(`notifications/${userId}`).push(notification)
                );
                await Promise.all(promises);
            }
        } else if (type === 'specific') {
            await db.ref(`notifications/${specificUserId}`).push(notification);
        }
        
        hideLoading();
        showToast('تم إرسال الإشعار بنجاح', 'success');
        
        closeModal('sendNotificationModal');
        const form = document.getElementById('sendNotificationForm');
        if (form) form.reset();
        
    } catch (error) {
        console.error('خطأ في إرسال الإشعار:', error);
        hideLoading();
        showToast('حدث خطأ أثناء إرسال الإشعار', 'error');
    }
}

async function markAllNotificationsAsRead() {
    try {
        showLoading();
        
        const snapshot = await db.ref('notifications').once('value');
        if (snapshot.exists()) {
            const updates = {};
            
            Object.keys(snapshot.val()).forEach(userId => {
                const userNotifications = snapshot.val()[userId];
                
                if (userNotifications && typeof userNotifications === 'object') {
                    Object.keys(userNotifications).forEach(notificationId => {
                        updates[`notifications/${userId}/${notificationId}/read`] = true;
                    });
                }
            });
            
            if (Object.keys(updates).length > 0) {
                await db.ref().update(updates);
            }
        }
        
        hideLoading();
        showToast('تم وضع جميع الإشعارات كمقروءة', 'success');
        
        loadAllNotifications();
        
    } catch (error) {
        console.error('خطأ في تعليم الإشعارات كمقروءة:', error);
        hideLoading();
        showToast('حدث خطأ أثناء تحديث الإشعارات', 'error');
    }
}

function markAllAsRead() {
    const badge = document.getElementById('notificationCount');
    if (badge) {
        badge.textContent = '0';
        badge.style.display = 'none';
    }
    
    const panel = document.getElementById('notificationPanel');
    if (panel) panel.classList.remove('show');
    
    showToast('تم وضع جميع الإشعارات كمقروءة', 'success');
}

function showAllNotifications() {
    const panel = document.getElementById('notificationPanel');
    if (panel) panel.classList.remove('show');
    
    const notificationsLink = document.querySelector('[data-section="notifications"]');
    if (notificationsLink) {
        notificationsLink.click();
    }
}

// =================== قسم الدعم الفني ===================

function loadSupportContent(type) {
    console.log(`تحميل محتوى الدعم من النوع: ${type}`);
    
    const validTypes = ['waiting', 'active', 'closed', 'reviews'];
    if (!validTypes.includes(type)) {
        console.warn(`نوع غير صالح: ${type}، استخدام الافتراضي 'waiting'`);
        type = 'waiting';
    }
    
    const supportTabs = document.querySelectorAll('.support-tab');
    supportTabs.forEach(tab => {
        tab.classList.remove('active');
        if (tab.getAttribute('data-type') === type) {
            tab.classList.add('active');
        }
    });
    
    switch(type) {
        case 'waiting':
            loadWaitingChats();
            break;
        case 'active':
            loadActiveChats();
            break;
        case 'closed':
            loadClosedChats();
            break;
        case 'reviews':
            loadSupportReviews();
            break;
        default:
            console.error(`نوع غير معالج: ${type}`);
            loadWaitingChats();
    }
}

async function loadWaitingChats() {
    console.log('بدء تحميل المحادثات قيد الانتظار...');
    
    try {
        showLoading();
        const container = document.getElementById('ticketsList');
        
        if (!container) {
            console.error('عنصر ticketsList غير موجود!');
            hideLoading();
            return;
        }
        
        container.innerHTML = '<div class="loading-tickets"><div class="spinner"></div><p>جاري تحميل المحادثات قيد الانتظار...</p></div>';
        
        const snapshot = await db.ref('support_chats').once('value');
        
        if (!snapshot.exists()) {
            showNoSupportChats('المحادثات قيد الانتظار');
            updateWaitingChatsCount(0);
            hideLoading();
            return;
        }
        
        const chatsData = snapshot.val();
        console.log('تم العثور على محادثات:', Object.keys(chatsData).length);
        
        const waitingChats = [];
        
        Object.entries(chatsData).forEach(([id, chat]) => {
            if (chat && chat.status === 'waiting') {
                waitingChats.push({
                    id,
                    ...chat,
                    unreadCount: chat.messages ? Object.values(chat.messages).filter(msg => 
                        msg.senderType === 'user' && !msg.read
                    ).length : 0
                });
            }
        });
        
        updateWaitingChatsCount(waitingChats.length);
        
        displayWaitingChats(waitingChats);
        hideLoading();
        
    } catch (error) {
        console.error('خطأ في تحميل المحادثات قيد الانتظار:', error);
        showToast('حدث خطأ في تحميل المحادثات قيد الانتظار', 'error');
        hideLoading();
    }
}

function displayWaitingChats(chats) {
    const container = document.getElementById('ticketsList');
    if (!container) return;
    
    if (!chats || chats.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-clock"></i>
                <p>لا توجد محادثات قيد الانتظار</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = chats.map(chat => {
        if (!chat) return '';
        
        const timeAgo = getTimeAgo(chat.createdAt);
        const unreadCount = chat.unreadCount || 0;
        
        return `
            <div class="ticket-item waiting" onclick="openChat('${chat.id}')">
                <div class="ticket-user">
                    <div class="user-avatar">
                        <img src="https://ui-avatars.com/api/?name=${encodeURIComponent(chat.userName || 'User')}&background=ff6b35&color=fff" alt="${chat.userName}">
                    </div>
                    <div class="user-info">
                        <h4>${chat.userName || 'مستخدم'}</h4>
                        <p>${getLastMessagePreview(chat.messages)}</p>
                        <div class="user-details">
                            <span class="user-id">ID: ${chat.userId ? chat.userId.substring(0, 8) : 'غير معروف'}</span>
                            <span class="ticket-time">منتظر منذ ${timeAgo}</span>
                        </div>
                    </div>
                </div>
                <div class="ticket-status">
                    <span class="status-badge status-waiting">قيد الانتظار</span>
                    ${unreadCount > 0 ? `<span class="unread-badge urgent">${unreadCount} جديد</span>` : ''}
                </div>
            </div>
        `;
    }).join('');
}

async function loadActiveChats() {
    console.log('بدء تحميل المحادثات النشطة...');
    
    try {
        showLoading();
        const container = document.getElementById('ticketsList');
        
        if (!container) {
            console.error('عنصر ticketsList غير موجود!');
            hideLoading();
            return;
        }
        
        container.innerHTML = '<div class="loading-tickets"><div class="spinner"></div><p>جاري تحميل المحادثات النشطة...</p></div>';
        
        const snapshot = await db.ref('support_chats').once('value');
        
        if (!snapshot.exists()) {
            showNoSupportChats('المحادثات النشطة');
            updateActiveChatsCount(0);
            hideLoading();
            return;
        }
        
        const chatsData = snapshot.val();
        console.log('تم العثور على محادثات:', Object.keys(chatsData).length);
        
        const activeChats = [];
        
        Object.entries(chatsData).forEach(([id, chat]) => {
            if (chat && (chat.status === 'active' || chat.status === 'connected' || chat.status === 'open')) {
                let unreadCount = 0;
                if (chat.messages && typeof chat.messages === 'object') {
                    unreadCount = Object.values(chat.messages).filter(msg =>
                        msg && msg.senderType === 'user' && !msg.read
                    ).length;
                }
                
                activeChats.push({
                    id,
                    ...chat,
                    unreadCount
                });
            }
        });
        
        console.log('عدد المحادثات النشطة:', activeChats.length);
        
        updateActiveChatsCount(activeChats.length);
        
        displayActiveChats(activeChats);
        hideLoading();
        
    } catch (error) {
        console.error('خطأ في تحميل المحادثات النشطة:', error);
        showToast('حدث خطأ في تحميل المحادثات النشطة', 'error');
        hideLoading();
    }
}

function displayActiveChats(chats) {
    const container = document.getElementById('ticketsList');
    if (!container) return;
    
    if (!chats || chats.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-comments"></i>
                <p>لا توجد محادثات نشطة</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = chats.map(chat => {
        if (!chat) return '';
        
        const timeAgo = getTimeAgo(chat.lastMessage || chat.createdAt);
        const unreadCount = chat.unreadCount || 0;
        const adminName = chat.assignedTo ? `مشرف ${chat.assignedTo.substring(0, 4)}` : 'غير معين';
        
        return `
            <div class="ticket-item active" onclick="openChat('${chat.id}')">
                <div class="ticket-user">
                    <div class="user-avatar">
                        <img src="https://ui-avatars.com/api/?name=${encodeURIComponent(chat.userName || 'User')}&background=10b981&color=fff" alt="${chat.userName}">
                    </div>
                    <div class="user-info">
                        <h4>${chat.userName || 'مستخدم'}</h4>
                        <p>${getLastMessagePreview(chat.messages)}</p>
                        <div class="user-details">
                            <span class="user-id">ID: ${chat.userId ? chat.userId.substring(0, 8) : 'غير معروف'}</span>
                            <span class="ticket-time">آخر نشاط ${timeAgo}</span>
                        </div>
                    </div>
                </div>
                <div class="ticket-status">
                    <span class="status-badge status-active">نشط</span>
                    <span class="assigned-admin">${adminName}</span>
                    ${unreadCount > 0 ? `<span class="unread-badge">${unreadCount}</span>` : ''}
                </div>
            </div>
        `;
    }).join('');
}

async function loadClosedChats() {
    console.log('بدء تحميل المحادثات المغلقة...');
    
    try {
        showLoading();
        const container = document.getElementById('ticketsList');
        
        if (!container) {
            console.error('عنصر ticketsList غير موجود!');
            hideLoading();
            return;
        }
        
        container.innerHTML = '<div class="loading-tickets"><div class="spinner"></div><p>جاري تحميل المحادثات المغلقة...</p></div>';
        
        const snapshot = await db.ref('support_chats').once('value');
        
        if (!snapshot.exists()) {
            showNoSupportChats('المحادثات المغلقة');
            updateClosedChatsCount(0);
            hideLoading();
            return;
        }
        
        const chatsData = snapshot.val();
        console.log('تم العثور على محادثات:', Object.keys(chatsData).length);
        
        const closedChats = [];
        
        Object.entries(chatsData).forEach(([id, chat]) => {
            if (chat && chat.status === 'closed') {
                closedChats.push({
                    id,
                    ...chat,
                    unreadCount: 0
                });
            }
        });
        
        updateClosedChatsCount(closedChats.length);
        
        displayClosedChats(closedChats);
        hideLoading();
        
    } catch (error) {
        console.error('خطأ في تحميل المحادثات المغلقة:', error);
        showToast('حدث خطأ في تحميل المحادثات المغلقة', 'error');
        hideLoading();
    }
}

function displayClosedChats(chats) {
    const container = document.getElementById('ticketsList');
    if (!container) return;
    
    if (!chats || chats.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-times-circle"></i>
                <p>لا توجد محادثات مغلقة</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = chats.map(chat => {
        if (!chat) return '';
        
        const timeAgo = getTimeAgo(chat.closedAt || chat.lastMessage || chat.createdAt);
        
        return `
            <div class="ticket-item closed" onclick="viewClosedChat('${chat.id}')">
                <div class="ticket-user">
                    <div class="user-avatar">
                        <img src="https://ui-avatars.com/api/?name=${encodeURIComponent(chat.userName || 'User')}&background=6366f1&color=fff" alt="${chat.userName}">
                    </div>
                    <div class="user-info">
                        <h4>${chat.userName || 'مستخدم'}</h4>
                        <p>${getLastMessagePreview(chat.messages)}</p>
                        <div class="user-details">
                            <span class="user-id">ID: ${chat.userId ? chat.userId.substring(0, 8) : 'غير معروف'}</span>
                            <span class="ticket-time">أغلقت منذ ${timeAgo}</span>
                        </div>
                    </div>
                </div>
                <div class="ticket-status">
                    <span class="status-badge status-closed">مغلق</span>
                    <span class="closed-by">بواسطة: ${chat.closedByAdmin || 'النظام'}</span>
                </div>
            </div>
        `;
    }).join('');
}

async function viewClosedChat(chatId) {
    console.log('عرض محادثة مغلقة:', chatId);
    
    try {
        showLoading();
        
        const snapshot = await db.ref(`support_chats/${chatId}`).once('value');
        if (!snapshot.exists()) {
            hideLoading();
            showToast('المحادثة غير موجودة', 'error');
            return;
        }
        
        const chat = snapshot.val();
        
        const modalHTML = `
            <div class="modal-content" style="max-width: 800px;">
                <div class="modal-header">
                    <h3><i class="fas fa-history"></i> محادثة مغلقة</h3>
                    <button class="close-modal" onclick="closeModal('viewClosedChatModal')">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <div class="chat-info-header">
                        <div class="chat-user-info">
                            <div class="user-avatar">
                                <img src="https://ui-avatars.com/api/?name=${encodeURIComponent(chat.userName || 'User')}&background=6366f1&color=fff" alt="${chat.userName}">
                            </div>
                            <div>
                                <h4>${chat.userName || 'مستخدم'}</h4>
                                <p>ID: ${chat.userId ? chat.userId.substring(0, 8) : 'غير معروف'}</p>
                            </div>
                        </div>
                        <div class="chat-details">
                            <div class="detail-item">
                                <span>تاريخ الافتتاح:</span>
                                <strong>${formatDate(chat.createdAt)}</strong>
                            </div>
                            <div class="detail-item">
                                <span>تاريخ الإغلاق:</span>
                                <strong>${formatDate(chat.closedAt)}</strong>
                            </div>
                            <div class="detail-item">
                                <span>عدد الرسائل:</span>
                                <strong>${chat.messages ? Object.keys(chat.messages).length : 0}</strong>
                            </div>
                        </div>
                    </div>
                    
                    <div class="closed-chat-messages" id="closedChatMessages" style="height: 400px; overflow-y: auto; margin-top: 20px; padding: 15px; background: #f8f9fa; border-radius: 8px;">
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn-secondary" onclick="closeModal('viewClosedChatModal')">إغلاق</button>
                    <button class="btn-primary" onclick="reopenChat('${chatId}')">
                        <i class="fas fa-redo"></i> إعادة فتح المحادثة
                    </button>
                </div>
            </div>
        `;
        
        let modal = document.getElementById('viewClosedChatModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'viewClosedChatModal';
            modal.className = 'modal';
            document.body.appendChild(modal);
        }
        
        modal.innerHTML = modalHTML;
        
        await loadClosedChatMessages(chatId, chat.messages);
        
        showModal('viewClosedChatModal');
        
        hideLoading();
        
    } catch (error) {
        console.error('خطأ في عرض المحادثة المغلقة:', error);
        hideLoading();
        showToast('حدث خطأ في عرض المحادثة المغلقة', 'error');
    }
}

async function loadClosedChatMessages(chatId, messages) {
    const container = document.getElementById('closedChatMessages');
    if (!container) return;
    
    container.innerHTML = '';
    
    if (!messages || typeof messages !== 'object') {
        container.innerHTML = `
            <div class="no-messages">
                <i class="fas fa-comment-slash"></i>
                <p>لا توجد رسائل في هذه المحادثة</p>
            </div>
        `;
        return;
    }
    
    const messagesArray = Object.entries(messages || {}).map(([id, message]) => ({
        id,
        ...message
    })).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
    
    if (messagesArray.length === 0) {
        container.innerHTML = `
            <div class="no-messages">
                <i class="fas fa-comment-slash"></i>
                <p>لا توجد رسائل في هذه المحادثة</p>
            </div>
        `;
        return;
    }
    
    messagesArray.forEach(message => {
        addClosedMessageToChat(message);
    });
    
    container.scrollTop = container.scrollHeight;
}

function addClosedMessageToChat(message) {
    if (!message) return;
    
    const container = document.getElementById('closedChatMessages');
    if (!container) return;
    
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${message.senderType === 'admin' ? 'admin-message' : 'user-message'}`;
    
    const messageTime = message.timestamp ?
        new Date(message.timestamp).toLocaleTimeString('ar-SA', {
            hour: '2-digit',
            minute: '2-digit'
        }) : 'الآن';
    
    const senderName = message.senderType === 'admin' ?
        'المشرف' :
        (message.senderName || 'المستخدم');
    
    messageDiv.innerHTML = `
        <div class="message-header">
            <span class="message-sender">${senderName}</span>
            <span class="message-time">${messageTime}</span>
        </div>
        <div class="message-content">
            <p>${message.text || 'رسالة فارغة'}</p>
        </div>
    `;
    
    container.appendChild(messageDiv);
}

async function openChat(chatId) {
    console.log('فتح محادثة:', chatId);
    
    if (!chatId) {
        console.error('chatId غير صالح');
        showToast('معرف المحادثة غير صالح', 'error');
        return;
    }
    
    try {
        showLoading();
        
        const snapshot = await db.ref(`support_chats/${chatId}`).once('value');
        if (!snapshot.exists()) {
            hideLoading();
            showToast('المحادثة غير موجودة', 'error');
            return;
        }
        
        const chat = snapshot.val();
        if (!chat) {
            hideLoading();
            showToast('بيانات المحادثة غير صالحة', 'error');
            return;
        }
        
        activeChatId = chatId;
        
        if (chat.status === 'waiting') {
            await db.ref(`support_chats/${chatId}`).update({
                status: 'active',
                assignedTo: currentAdmin.id,
                assignedAt: Date.now(),
                lastMessage: Date.now()
            });
        }
        
        const ticketsList = document.getElementById('ticketsList');
        const chatContainer = document.getElementById('chatContainer');
        
        if (ticketsList) ticketsList.style.display = 'none';
        if (chatContainer) {
            chatContainer.style.display = 'block';
            
            document.getElementById('chatUserName').textContent = chat.userName || 'مستخدم';
            document.getElementById('chatUserAvatar').src = `https://ui-avatars.com/api/?name=${encodeURIComponent(chat.userName || 'User')}&background=6366f1&color=fff`;
            document.getElementById('chatUserStatus').textContent = 'نشط';
            document.getElementById('chatUserStatus').className = 'status-active';
            
            document.getElementById('chatMessageInput').disabled = false;
            document.getElementById('sendMessageBtn').disabled = false;
        }
        
        await loadChatMessages(chatId);
        
        setupChatListener(chatId);
        
        hideLoading();
        showToast('تم فتح المحادثة', 'success');
        
        updateAllChatsCounts();
        
    } catch (error) {
        console.error('خطأ في فتح المحادثة:', error);
        hideLoading();
        showToast('حدث خطأ في فتح المحادثة', 'error');
    }
}

function getLastMessagePreview(messages) {
    if (!messages || typeof messages !== 'object') {
        return 'لا توجد رسائل';
    }
    
    try {
        const messagesArray = Object.values(messages);
        if (messagesArray.length === 0) {
            return 'لا توجد رسائل';
        }
        
        messagesArray.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        
        const lastMessage = messagesArray[0];
        if (!lastMessage || typeof lastMessage !== 'object' || !lastMessage.text) {
            return 'رسالة غير مقروءة';
        }
        
        const text = String(lastMessage.text);
        return text.length > 30 
            ? text.substring(0, 30) + '...' 
            : text;
        
    } catch (error) {
        console.error('خطأ في عرض الرسالة الأخيرة:', error);
        return 'رسالة غير مقروءة';
    }
}

async function loadChatMessages(chatId) {
    console.log('تحميل رسائل المحادثة:', chatId);
    
    try {
        const snapshot = await db.ref(`support_chats/${chatId}/messages`).once('value');
        const chatMessages = document.getElementById('chatMessages');
        
        if (!chatMessages) {
            console.error('عنصر chatMessages غير موجود!');
            return;
        }
        
        chatMessages.innerHTML = '';
        
        if (snapshot.exists()) {
            const messages = snapshot.val();
            
            const messagesArray = Object.entries(messages || {}).map(([id, message]) => ({
                id,
                ...message
            })).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
            
            if (messagesArray.length === 0) {
                chatMessages.innerHTML = `
                    <div class="no-messages">
                        <i class="fas fa-comment-slash"></i>
                        <p>لا توجد رسائل في هذه المحادثة بعد</p>
                    </div>
                `;
            } else {
                messagesArray.forEach(message => {
                    addMessageToChat(message);
                });
            }
        }
        
        chatMessages.scrollTop = chatMessages.scrollHeight;
        
    } catch (error) {
        console.error('خطأ في تحميل الرسائل:', error);
        showToast('حدث خطأ في تحميل الرسائل', 'error');
    }
}

function addMessageToChat(message) {
    if (!message || !message.text) {
        console.error('رسالة غير صالحة:', message);
        return;
    }
    
    const chatMessages = document.getElementById('chatMessages');
    if (!chatMessages) {
        console.error('عنصر chatMessages غير موجود!');
        return;
    }
    
    const noMessagesDiv = chatMessages.querySelector('.no-messages');
    if (noMessagesDiv) {
        noMessagesDiv.remove();
    }
    
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${message.senderType === 'admin' ? 'admin-message' : 'user-message'}`;
    
    const messageTime = message.timestamp ? 
        new Date(message.timestamp).toLocaleTimeString('ar-SA', {
            hour: '2-digit',
            minute: '2-digit'
        }) : 'الآن';
    
    messageDiv.innerHTML = `
        <div class="message-content">
            <p>${escapeHtml(message.text)}</p>
            <span class="message-time">${messageTime}</span>
        </div>
    `;
    
    chatMessages.appendChild(messageDiv);
    
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function setupChatListener(chatId) {
    console.log('إعداد مستمع للمحادثة:', chatId);
    
    if (activeChatListener) {
        try {
            activeChatListener();
        } catch (error) {
            console.warn('خطأ في إزالة المستمع القديم:', error);
        }
        activeChatListener = null;
    }
    
    if (!chatId) {
        console.error('chatId غير صالح:', chatId);
        return;
    }
    
    const messagesRef = db.ref(`support_chats/${chatId}/messages`);
    
    activeChatListener = messagesRef.on('child_added', (snapshot) => {
        console.log('حدث child_added - نوع:', typeof snapshot, 'قيمة:', snapshot);
        
        if (!snapshot) {
            console.error('Snapshot is null or undefined');
            return;
        }
        
        try {
            const message = snapshot.val();
            console.log('رسالة جديدة - النوع:', typeof message, 'المحتوى:', message);
            
            if (message && typeof message === 'object') {
                addMessageToChat(message);
                
                const ticketsList = document.getElementById('ticketsList');
                if (ticketsList && ticketsList.style.display !== 'none') {
                    updateAllChatsCounts();
                }
            }
        } catch (error) {
            console.error('خطأ في معالجة الرسالة:', error);
        }
    }, (error) => {
        console.error('خطأ في مستمع الرسائل:', error);
        if (error.code === 'PERMISSION_DENIED') {
            console.error('الإذن مرفوض للوصول إلى الرسائل');
        }
    });
    
    console.log('تم إعداد المستمع للمحادثة:', chatId);
}

async function sendSupportMessage() {
    if (!activeChatId) {
        showToast('لم يتم فتح أي محادثة', 'error');
        return;
    }
    
    const input = document.getElementById('chatMessageInput');
    const message = input?.value.trim();
    
    if (!message) {
        showToast('يرجى كتابة رسالة', 'warning');
        return;
    }
    
    try {
        showLoading();
        
        await db.ref(`support_chats/${activeChatId}/messages`).push({
            text: message,
            senderId: currentAdmin.id,
            senderType: 'admin',
            timestamp: Date.now(),
            read: true
        });
        
        await db.ref(`support_chats/${activeChatId}`).update({
            lastMessage: Date.now(),
            status: 'active'
        });
        
        if (input) input.value = '';
        
        hideLoading();
        
    } catch (error) {
        console.error('خطأ في إرسال الرسالة:', error);
        hideLoading();
        showToast('حدث خطأ في إرسال الرسالة', 'error');
    }
}

async function closeChat() {
    if (!activeChatId) {
        console.log('لا توجد محادثة نشطة للإغلاق');
        closeChatUI();
        return;
    }
    
    const confirmClose = confirm('هل تريد إغلاق هذه المحادثة؟');
    if (!confirmClose) {
        return;
    }
    
    try {
        showLoading();
        
        await db.ref(`support_chats/${activeChatId}`).update({
            status: 'closed',
            closedAt: Date.now(),
            closedByAdmin: currentAdmin.id || 'المشرف',
            closedBy: currentAdmin.id,
            lastMessage: Date.now()
        });
        
        const finalMessage = {
            text: 'تم إغلاق المحادثة من قبل المشرف. شكراً لتواصلك معنا!',
            senderType: 'admin',
            senderId: currentAdmin.id,
            senderName: currentAdmin.name || 'المشرف',
            timestamp: Date.now(),
            read: true,
            isSystemMessage: true
        };
        
        await db.ref(`support_chats/${activeChatId}/messages`).push(finalMessage);
        
        if (activeChatListener) {
            try {
                activeChatListener();
            } catch (error) {
                console.warn('خطأ في إزالة المستمع:', error);
            }
            activeChatListener = null;
        }
        
        hideLoading();
        showToast('تم إغلاق المحادثة بنجاح', 'success');
        
        closeChatUI();
        
        updateAllChatsCounts();
        
        const activeTab = document.querySelector('.support-tab.active');
        if (activeTab) {
            const type = activeTab.getAttribute('data-type');
            loadSupportContent(type);
        }
        
    } catch (error) {
        console.error('خطأ في إغلاق المحادثة:', error);
        hideLoading();
        showToast('حدث خطأ في إغلاق المحادثة', 'error');
        closeChatUI();
    }
}

function closeChatUI() {
    const chatContainer = document.getElementById('chatContainer');
    const ticketsList = document.getElementById('ticketsList');
    
    if (chatContainer) {
        chatContainer.style.display = 'none';
    }
    
    if (ticketsList) {
        ticketsList.style.display = 'block';
    }
    
    if (activeChatListener) {
        try {
            activeChatListener();
        } catch (error) {
            console.warn('خطأ في إزالة المستمع:', error);
        }
        activeChatListener = null;
    }
    
    activeChatId = null;
    
    const messageInput = document.getElementById('chatMessageInput');
    const sendButton = document.getElementById('sendMessageBtn');
    
    if (messageInput) {
        messageInput.value = '';
        messageInput.disabled = true;
    }
    
    if (sendButton) {
        sendButton.disabled = true;
    }
}

async function loadSupportReviews() {
    try {
        showLoading();
        const container = document.getElementById('ticketsList');
        
        if (!container) {
            hideLoading();
            return;
        }
        
        container.innerHTML = '<div class="loading-tickets"><div class="spinner"></div><p>جاري تحميل التقييمات...</p></div>';
        
        const snapshot = await db.ref('support_reviews').once('value');
        
        if (!snapshot.exists()) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-star"></i>
                    <p>لا توجد تقييمات حالياً</p>
                </div>
            `;
        } else {
            const reviews = snapshot.val();
            container.innerHTML = Object.entries(reviews).map(([id, review]) => `
                <div class="review-item">
                    <div class="review-header">
                        <div class="review-user">
                            <span class="review-name">${review.userName || 'مستخدم'}</span>
                            <div class="review-stars">
                                ${'★'.repeat(review.rating || 5)}${'☆'.repeat(5 - (review.rating || 5))}
                            </div>
                        </div>
                        <span class="review-time">${formatDate(review.timestamp)}</span>
                    </div>
                    <p class="review-comment">${review.comment || 'لا يوجد تعليق'}</p>
                </div>
            `).join('');
        }
        
        hideLoading();
        
    } catch (error) {
        console.error('خطأ في تحميل التقييمات:', error);
        hideLoading();
        showToast('حدث خطأ في تحميل التقييمات', 'error');
    }
}

function toggleChatFullscreen() {
    const container = document.getElementById('chatContainer');
    if (container) {
        container.classList.toggle('fullscreen');
    }
}

async function transferChat() {
    const adminId = prompt('أدخل ID المشرف الذي تريد نقل المحادثة إليه:');
    if (!adminId) return;
    
    try {
        if (!activeChatId) {
            showToast('لم يتم فتح أي محادثة', 'error');
            return;
        }
        
        await db.ref(`support_chats/${activeChatId}`).update({
            assignedTo: adminId,
            updatedAt: Date.now()
        });
        
        showToast('تم نقل المحادثة بنجاح', 'success');
        
    } catch (error) {
        console.error('خطأ في نقل المحادثة:', error);
        showToast('حدث خطأ في نقل المحادثة', 'error');
    }
}

// =================== قسم الإعدادات ===================

async function loadSettings() {
    try {
        const snapshot = await db.ref('settings').once('value');
        
        if (snapshot.exists()) {
            const settings = snapshot.val();
            
            if (settings.storeName) {
                const storeNameEl = document.getElementById('storeName');
                if (storeNameEl) storeNameEl.value = settings.storeName;
            }
            if (settings.storeDescription) {
                const storeDescriptionEl = document.getElementById('storeDescription');
                if (storeDescriptionEl) storeDescriptionEl.value = settings.storeDescription;
            }
            if (settings.welcomeMessage) {
                const welcomeMessageEl = document.getElementById('welcomeMessage');
                if (welcomeMessageEl) welcomeMessageEl.value = settings.welcomeMessage;
            }
            if (settings.supportEmail) {
                const supportEmailEl = document.getElementById('supportEmail');
                if (supportEmailEl) supportEmailEl.value = settings.supportEmail;
            }
            if (settings.supportPhone) {
                const supportPhoneEl = document.getElementById('supportPhone');
                if (supportPhoneEl) supportPhoneEl.value = settings.supportPhone;
            }
            
            if (settings.payment) {
                if (settings.payment.bankakAccount) {
                    const bankakAccountEl = document.getElementById('bankakAccount');
                    if (bankakAccountEl) bankakAccountEl.value = settings.payment.bankakAccount;
                }
                if (settings.payment.accountHolder) {
                    const accountHolderEl = document.getElementById('accountHolder');
                    if (accountHolderEl) accountHolderEl.value = settings.payment.accountHolder;
                }
                if (settings.payment.mycashAccount) {
                    const mycashAccountEl = document.getElementById('mycashAccount');
                    if (mycashAccountEl) mycashAccountEl.value = settings.payment.mycashAccount;
                }
                if (settings.payment.minCharge) {
                    const minChargeEl = document.getElementById('minCharge');
                    if (minChargeEl) minChargeEl.value = settings.payment.minCharge;
                }
                if (settings.payment.maxCharge) {
                    const maxChargeEl = document.getElementById('maxCharge');
                    if (maxChargeEl) maxChargeEl.value = settings.payment.maxCharge;
                }
            }
        }
        
        await loadAdmins();
        
    } catch (error) {
        console.error('خطأ في تحميل الإعدادات:', error);
        showToast('حدث خطأ في تحميل الإعدادات', 'error');
    }
}

async function loadAdmins() {
    try {
        const snapshot = await db.ref('admins').once('value');
        
        const container = document.getElementById('adminsList');
        if (!container) return;
        
        container.innerHTML = '';
        
        if (!snapshot.exists()) {
            container.innerHTML = `
                <div class="no-data">
                    <i class="fas fa-user-shield"></i>
                    <p>لا يوجد مشرفين</p>
                </div>
            `;
            return;
        }
        
        const admins = snapshot.val();
        
        Object.entries(admins).forEach(([id, admin]) => {
            if (!admin) return;
            if (id === currentAdmin.id) return;
            
            const adminItem = document.createElement('div');
            adminItem.className = 'admin-item';
            adminItem.innerHTML = `
                <div class="admin-item-info">
                    <div class="admin-item-avatar">
                        <img src="https://ui-avatars.com/api/?name=${encodeURIComponent(admin.name || 'Admin')}&background=6366f1&color=fff" alt="${admin.name}">
                    </div>
                    <div class="admin-item-details">
                        <h4>${admin.name || 'مشرف'}</h4>
                        <p>${admin.email || 'لا يوجد بريد'}</p>
                        <span class="admin-role ${admin.role || 'admin'}">${getRoleText(admin.role)}</span>
                    </div>
                </div>
                <div class="admin-item-actions">
                    <button class="btn-sm btn-danger" onclick="deleteAdmin('${id}')">
                        <i class="fas fa-trash"></i> حذف
                    </button>
                </div>
            `;
            container.appendChild(adminItem);
        });
        
    } catch (error) {
        console.error('خطأ في تحميل المشرفين:', error);
    }
}

function showAddAdminModal() {
    showModal('addAdminModal');
}

async function saveNewAdmin() {
    const name = document.getElementById('newAdminName')?.value.trim();
    const email = document.getElementById('newAdminEmail')?.value.trim();
    const username = document.getElementById('newAdminUsername')?.value.trim();
    const password = document.getElementById('newAdminPassword')?.value;
    const confirmPassword = document.getElementById('newAdminConfirmPassword')?.value;
    const role = document.getElementById('newAdminRole')?.value;
    
    if (!name || !email || !username || !password || !confirmPassword) {
        showToast('يرجى ملء جميع الحقول المطلوبة', 'warning');
        return;
    }
    
    if (password !== confirmPassword) {
        showToast('كلمة المرور غير متطابقة', 'error');
        return;
    }
    
    try {
        showLoading();
        
        const snapshot = await db.ref('admins').once('value');
        const admins = snapshot.val();
        
        if (admins) {
            const existingAdmin = Object.values(admins).find(a => a && a.username === username);
            if (existingAdmin) {
                hideLoading();
                showToast('اسم المستخدم مسجل مسبقاً', 'error');
                return;
            }
        }
        
        const newAdmin = {
            name,
            email,
            username,
            password,
            role: role || 'admin',
            createdAt: Date.now(),
            lastLogin: null,
            status: 'active'
        };
        
        await db.ref('admins').push(newAdmin);
        
        hideLoading();
        showToast('تم إضافة المشرف بنجاح', 'success');
        
        closeModal('addAdminModal');
        const form = document.getElementById('addAdminForm');
        if (form) form.reset();
        
        loadAdmins();
        
    } catch (error) {
        console.error('خطأ في إضافة المشرف:', error);
        hideLoading();
        showToast('حدث خطأ أثناء إضافة المشرف', 'error');
    }
}
// Firebase helper functions
// Firebase helper functions
async function getFromFirebase(path) {
    try {
        const snapshot = await db.ref(path).once('value');
        return snapshot.exists() ? snapshot.val() : null;
    } catch (error) {
        console.error('خطأ في قراءة Firebase:', error);
        return null;
    }
}

async function updateFirebase(path, data) {
    try {
        await db.ref(path).update(data);
        return true;
    } catch (error) {
        console.error('خطأ في تحديث Firebase:', error);
        return false;
    }
}

async function batchUpdateFirebase(updates) {
    try {
        await db.ref().update(updates);
        return true;
    } catch (error) {
        console.error('خطأ في التحديث الدفعي لـ Firebase:', error);
        return false;
    }
}

async function pushToFirebase(path, data) {
    try {
        const newRef = await db.ref(path).push();
        await newRef.set(data);
        return newRef.key;
    } catch (error) {
        console.error('خطأ في إضافة بيانات لـ Firebase:', error);
        return null;
    }
}

async function removeFirebase(path) {
    try {
        await db.ref(path).remove();
        return true;
    } catch (error) {
        console.error('خطأ في حذف بيانات من Firebase:', error);
        return false;
    }
}

async function updateFirebase(path, data) {
    if (!window.firebaseDB) return;
    
    try {
        await window.firebaseUpdate(window.firebaseRef(window.firebaseDB, path), data);
        return true;
    } catch (error) {
        console.error('خطأ في تحديث Firebase:', error);
        return false;
    }
}

async function batchUpdateFirebase(updates) {
    if (!window.firebaseDB) return;
    
    try {
        await window.firebaseUpdate(window.firebaseRef(window.firebaseDB, '/'), updates);
        return true;
    } catch (error) {
        console.error('خطأ في التحديث الدفعي لـ Firebase:', error);
        return false;
    }
}

async function pushToFirebase(path, data) {
    if (!window.firebaseDB) return null;
    
    try {
        const newRef = window.firebasePush(window.firebaseRef(window.firebaseDB, path));
        await window.firebaseSet(newRef, data);
        return newRef.key;
    } catch (error) {
        console.error('خطأ في إضافة بيانات لـ Firebase:', error);
        return null;
    }
}
async function deleteAdmin(adminId) {
    if (!confirm('هل تريد حذف هذا المشرف؟')) return;
    
    try {
        showLoading();
        
        await db.ref(`admins/${adminId}`).remove();
        
        hideLoading();
        showToast('تم حذف المشرف بنجاح', 'success');
        
        loadAdmins();
        
    } catch (error) {
        console.error('خطأ في حذف المشرف:', error);
        hideLoading();
        showToast('حدث خطأ أثناء حذف المشرف', 'error');
    }
}

async function saveAllSettings() {
    try {
        showLoading();
        
        const settings = {
            storeName: document.getElementById('storeName')?.value || '',
            storeDescription: document.getElementById('storeDescription')?.value || '',
            welcomeMessage: document.getElementById('welcomeMessage')?.value || '',
            supportEmail: document.getElementById('supportEmail')?.value || '',
            supportPhone: document.getElementById('supportPhone')?.value || '',
            updatedAt: Date.now()
        };
        
        const paymentSettings = {
            bankakAccount: document.getElementById('bankakAccount')?.value || '',
            accountHolder: document.getElementById('accountHolder')?.value || '',
            mycashAccount: document.getElementById('mycashAccount')?.value || '',
            minCharge: parseInt(document.getElementById('minCharge')?.value) || 100,
            maxCharge: parseInt(document.getElementById('maxCharge')?.value) || 100000
        };
        
        await db.ref('settings').update(settings);
        await db.ref('settings/payment').update(paymentSettings);
        
        hideLoading();
        showToast('تم حفظ الإعدادات بنجاح', 'success');
        
    } catch (error) {
        console.error('خطأ في حفظ الإعدادات:', error);
        hideLoading();
        showToast('حدث خطأ أثناء حفظ الإعدادات', 'error');
    }
}

// =================== وظائف إضافية ===================

function refreshDashboard() {
    loadDashboardData();
}

function adminLogout() {
    if (confirm('هل تريد تسجيل الخروج؟')) {
        localStorage.removeItem('blackstore_admin');
        currentAdmin = null;
        showAdminLogin();
        showToast('تم تسجيل الخروج بنجاح', 'success');
    }
}// Initialize P2P section when loaded
function initP2PSection() {
    console.log('تهيئة قسم P2P...');
    
    // Set up tab switching
    document.querySelectorAll('.p2p-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            const tabName = tab.dataset.tab;
            
            // Update active tab
            document.querySelectorAll('.p2p-tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            currentP2PTab = tabName;
            
            // Show corresponding content
            document.querySelectorAll('.p2p-tab-content').forEach(content => {
                content.classList.remove('active');
            });
            document.getElementById(`${tabName}Tab`).classList.add('active');
        });
    });
    
    // Set up search and filter events
    const listingsSearch = document.getElementById('listingsSearch');
    const listingsStatusFilter = document.getElementById('listingsStatusFilter');
    const listingsGameFilter = document.getElementById('listingsGameFilter');
    
    if (listingsSearch) {
        listingsSearch.addEventListener('input', updateListingsTab);
    }
    if (listingsStatusFilter) {
        listingsStatusFilter.addEventListener('change', updateListingsTab);
    }
    if (listingsGameFilter) {
        listingsGameFilter.addEventListener('change', updateListingsTab);
    }
    
    // Load initial data
    loadP2PData();
}

// Call init when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    // Initialize P2P section when it becomes active
    const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            if (mutation.target.id === 'p2p' && mutation.target.classList.contains('active')) {
                if (!window.p2pInitialized) {
                    initP2PSection();
                    window.p2pInitialized = true;
                }
            }
        });
    });
    
    // Observe the P2P section
    const p2pSection = document.getElementById('p2p');
    if (p2pSection) {
        observer.observe(p2pSection, { attributes: true, attributeFilter: ['class'] });
    }
});
// ================== P2P Tab Update Functions ==================

function updateListingsTab() {
    const container = document.getElementById('listingsTab');
    if (!container) return;
    
    let filteredListings = p2pData.listings || [];
    
    // تصفية حسب البحث
    const searchTerm = document.getElementById('listingsSearch')?.value.toLowerCase() || '';
    if (searchTerm) {
        filteredListings = filteredListings.filter(listing => 
            (listing.title?.toLowerCase().includes(searchTerm)) ||
            (listing.sellerName?.toLowerCase().includes(searchTerm)) ||
            (listing.description?.toLowerCase().includes(searchTerm))
        );
    }
    
    // تصفية حسب الحالة
    const statusFilter = document.getElementById('listingsStatusFilter')?.value || 'all';
    if (statusFilter !== 'all') {
        filteredListings = filteredListings.filter(listing => listing.status === statusFilter);
    }
    
    // تصفية حسب اللعبة
    const gameFilter = document.getElementById('listingsGameFilter')?.value || 'all';
    if (gameFilter !== 'all') {
        filteredListings = filteredListings.filter(listing => listing.game === gameFilter);
    }
    
    // حساب الصفحات
    const totalPages = Math.ceil(filteredListings.length / 10);
    const startIndex = (listingsPage - 1) * 10;
    const endIndex = startIndex + 10;
    const pageListings = filteredListings.slice(startIndex, endIndex);
    
    // عرض البيانات
    if (pageListings.length === 0) {
        container.innerHTML = `
            <div class="no-data">
                <i class="fas fa-box-open"></i>
                <p>لا توجد إعلانات</p>
            </div>
        `;
    } else {
        container.innerHTML = pageListings.map(listing => {
            const gameName = getGameName(listing.game);
            const gameIcon = getGameIcon(listing.game);
            const statusText = getStatusText(listing.status);
            const price = formatCurrency(listing.price || 0);
            const date = formatDate(listing.createdAt);
            
            return `
                <div class="p2p-listing-row">
                    <div class="listing-info">
                        <div class="listing-icon">${gameIcon}</div>
                        <div class="listing-details">
                            <h4>${listing.title || 'بدون عنوان'}</h4>
                            <div class="listing-meta">
                                <span class="seller">👤 ${listing.sellerName || 'غير معروف'}</span>
                                <span class="game">${gameName}</span>
                                <span class="price">💰 ${price} ج.س</span>
                                <span class="date">📅 ${date}</span>
                            </div>
                            <p class="listing-description">${listing.description || 'لا يوجد وصف'}</p>
                        </div>
                    </div>
                    <div class="listing-status">
                        <span class="status-badge ${listing.status}">${statusText}</span>
                    </div>
                    <div class="listing-actions">
                        <button class="action-btn view" onclick="viewP2PListing('${listing.id}')" title="عرض">
                            <i class="fas fa-eye"></i>
                        </button>
                        ${listing.status === 'under_review' ? `
                        <button class="action-btn success" onclick="approveP2PListing('${listing.id}')" title="موافقة">
                            <i class="fas fa-check"></i>
                        </button>
                        <button class="action-btn danger" onclick="rejectP2PListing('${listing.id}')" title="رفض">
                            <i class="fas fa-times"></i>
                        </button>
                        ` : ''}
                        ${listing.status === 'available' ? `
                        <button class="action-btn warning" onclick="suspendP2PListing('${listing.id}')" title="تعليق">
                            <i class="fas fa-pause"></i>
                        </button>
                        ` : ''}
                        <button class="action-btn danger" onclick="deleteP2PListing('${listing.id}')" title="حذف">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    }
    
    // تحديث معلومات الصفحة
    const pageInfo = document.getElementById('listingsPageInfo');
    if (pageInfo) {
        pageInfo.textContent = `الصفحة ${listingsPage} من ${totalPages}`;
    }
}

function updateTransactionsTab() {
    const container = document.getElementById('transactionsTab');
    if (!container) return;
    
    let filteredTransactions = p2pData.transactions || [];
    
    // حساب الصفحات
    const totalPages = Math.ceil(filteredTransactions.length / 10);
    const startIndex = (transactionsPage - 1) * 10;
    const endIndex = startIndex + 10;
    const pageTransactions = filteredTransactions.slice(startIndex, endIndex);
    
    // عرض البيانات
    if (pageTransactions.length === 0) {
        container.innerHTML = `
            <div class="no-data">
                <i class="fas fa-exchange-alt"></i>
                <p>لا توجد معاملات</p>
            </div>
        `;
    } else {
        container.innerHTML = pageTransactions.map(transaction => `
            <div class="p2p-transaction-row">
                <div class="transaction-info">
                    <div class="transaction-icon">💸</div>
                    <div class="transaction-details">
                        <h4>${transaction.title || transaction.listingTitle || 'معاملة'}</h4>
                        <div class="transaction-meta">
                            <span class="buyer">👤 ${transaction.buyerName || 'غير معروف'}</span>
                            <span class="seller">👨‍💼 ${transaction.sellerName || 'غير معروف'}</span>
                            <span class="amount">${formatCurrency(transaction.price || 0)} ج.س</span>
                            <span class="fees">رسوم: ${formatCurrency(transaction.fees || 0)} ج.س</span>
                            <span class="date">${formatDate(transaction.createdAt)}</span>
                        </div>
                    </div>
                </div>
                <div class="transaction-status">
                    <span class="status-badge ${transaction.status}">${getStatusText(transaction.status)}</span>
                </div>
                <div class="transaction-actions">
                    <button class="action-btn view" onclick="viewP2PTransaction('${transaction.id}')" title="عرض">
                        <i class="fas fa-eye"></i>
                    </button>
                    ${transaction.status === 'under_review' ? `
                    <button class="action-btn success" onclick="completeP2PTransaction('${transaction.id}')" title="إكمال">
                        <i class="fas fa-check"></i>
                    </button>
                    <button class="action-btn danger" onclick="cancelP2PTransaction('${transaction.id}')" title="إلغاء">
                        <i class="fas fa-times"></i>
                    </button>
                    ` : ''}
                </div>
            </div>
        `).join('');
    }
    
    // تحديث معلومات الصفحة
    const pageInfo = document.getElementById('transactionsPageInfo');
    if (pageInfo) {
        pageInfo.textContent = `الصفحة ${transactionsPage} من ${totalPages}`;
    }
}

function updateDisputesTab() {
    const container = document.getElementById('disputesTab');
    if (!container) return;
    
    let filteredDisputes = p2pData.disputes || [];
    
    if (filteredDisputes.length === 0) {
        container.innerHTML = `
            <div class="no-data">
                <i class="fas fa-gavel"></i>
                <p>لا توجد مشاكل</p>
            </div>
        `;
    } else {
        container.innerHTML = filteredDisputes.map(dispute => `
            <div class="p2p-dispute-row">
                <div class="dispute-info">
                    <div class="dispute-icon">⚖️</div>
                    <div class="dispute-details">
                        <h4>مشكلة #${dispute.id?.substring(0, 8) || 'N/A'}</h4>
                        <div class="dispute-meta">
                            <span class="type">${getReportTypeText(dispute.type)}</span>
                            <span class="reporter">👤 ${dispute.reporterName || 'غير معروف'}</span>
                            <span class="reported">🎯 ${dispute.reportedName || 'غير معروف'}</span>
                            <span class="date">${formatDate(dispute.createdAt)}</span>
                        </div>
                        <p class="dispute-reason">${dispute.reason || dispute.description || 'لا يوجد وصف'}</p>
                    </div>
                </div>
                <div class="dispute-status">
                    <span class="status-badge ${dispute.status}">${getStatusText(dispute.status)}</span>
                </div>
                <div class="dispute-actions">
                    <button class="action-btn view" onclick="viewP2PDispute('${dispute.id}')" title="عرض">
                        <i class="fas fa-eye"></i>
                    </button>
                    ${dispute.status === 'open' ? `
                    <button class="action-btn success" onclick="resolveP2PDispute('${dispute.id}')" title="حل">
                        <i class="fas fa-check"></i>
                    </button>
                    ` : ''}
                </div>
            </div>
        `).join('');
    }
}

function updateReportsTab() {
    const container = document.getElementById('reportsTab');
    if (!container) return;
    
    let filteredReports = p2pData.reports || [];
    
    if (filteredReports.length === 0) {
        container.innerHTML = `
            <div class="no-data">
                <i class="fas fa-flag"></i>
                <p>لا توجد تقارير</p>
            </div>
        `;
    } else {
        container.innerHTML = filteredReports.map(report => `
            <div class="p2p-report-row">
                <div class="report-info">
                    <div class="report-icon">🚩</div>
                    <div class="report-details">
                        <h4>تقرير #${report.id?.substring(0, 8) || 'N/A'}</h4>
                        <div class="report-meta">
                            <span class="type">${getReportTypeText(report.type)}</span>
                            <span class="reporter">👤 ${report.reporterName || 'غير معروف'}</span>
                            <span class="date">${formatDate(report.timestamp)}</span>
                        </div>
                        <p class="report-reason">${report.reason || report.description || 'لا يوجد وصف'}</p>
                    </div>
                </div>
                <div class="report-status">
                    <span class="status-badge ${report.status}">${getStatusText(report.status)}</span>
                </div>
                <div class="report-actions">
                    <button class="action-btn view" onclick="viewP2PReport('${report.id}')" title="عرض">
                        <i class="fas fa-eye"></i>
                    </button>
                    ${report.status === 'pending' ? `
                    <button class="action-btn success" onclick="handleP2PReport('${report.id}', 'resolved')" title="معالجة">
                        <i class="fas fa-check"></i>
                    </button>
                    ` : ''}
                </div>
            </div>
        `).join('');
    }
}

function updateTopSellersTab() {
    const container = document.getElementById('topSellersTab');
    if (!container) return;
    
    let filteredSellers = p2pData.topSellers || [];
    
    if (filteredSellers.length === 0) {
        container.innerHTML = `
            <div class="no-data">
                <i class="fas fa-trophy"></i>
                <p>لا توجد بيانات للبائعين</p>
            </div>
        `;
    } else {
        container.innerHTML = filteredSellers.map((seller, index) => `
            <div class="top-seller-row">
                <div class="seller-rank">${index + 1}</div>
                <div class="seller-info">
                    <div class="seller-avatar">
                        <img src="https://ui-avatars.com/api/?name=${encodeURIComponent(seller.name)}&background=6366f1&color=fff" alt="${seller.name}">
                    </div>
                    <div class="seller-details">
                        <h4>${seller.name}</h4>
                        <div class="seller-meta">
                            <span class="sales">${seller.successfulSales || seller.sales || 0} صفقة</span>
                            <span class="amount">${formatCurrency(seller.totalSalesAmount || seller.totalAmount || 0)} ج.س</span>
                            <span class="rating">${seller.rating || 0} ⭐</span>
                        </div>
                    </div>
                </div>
                <div class="seller-actions">
                    <button class="action-btn view" onclick="viewP2PSeller('${seller.id}')" title="عرض">
                        <i class="fas fa-eye"></i>
                    </button>
                    <button class="action-btn message" onclick="messageP2PSeller('${seller.id}')" title="رسالة">
                        <i class="fas fa-envelope"></i>
                    </button>
                </div>
            </div>
        `).join('');
    }
}
// ================== P2P Management Actions ==================

async function viewP2PListing(listingId) {
    try {
        showLoading();
        
        const listing = p2pData.listings.find(l => l.id === listingId);
        if (!listing) {
            showToast('الإعلان غير موجود', 'error');
            hideLoading();
            return;
        }
        
        // عرض تفاصيل الإعلان
        const modalContent = `
            <div class="modal-content" style="max-width: 600px;">
                <div class="modal-header">
                    <h3><i class="fas fa-eye"></i> تفاصيل الإعلان</h3>
                    <button class="close-modal" onclick="closeModal('p2pListingModal')">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <div class="details-grid">
                        <div class="detail-item">
                            <span class="label">عنوان الإعلان:</span>
                            <span class="value">${listing.title || 'بدون عنوان'}</span>
                        </div>
                        <div class="detail-item">
                            <span class="label">البائع:</span>
                            <span class="value">${listing.sellerName || 'غير معروف'}</span>
                        </div>
                        <div class="detail-item">
                            <span class="label">معرف البائع:</span>
                            <span class="value">${listing.sellerId?.substring(0, 12) || 'غير معروف'}</span>
                        </div>
                        <div class="detail-item">
                            <span class="label">اللعبة:</span>
                            <span class="value">${getGameName(listing.game)}</span>
                        </div>
                        <div class="detail-item">
                            <span class="label">السعر:</span>
                            <span class="value">${formatCurrency(listing.price || 0)} ج.س</span>
                        </div>
                        <div class="detail-item">
                            <span class="label">الحالة:</span>
                            <span class="value status-badge ${listing.status}">${getStatusText(listing.status)}</span>
                        </div>
                        <div class="detail-item">
                            <span class="label">تاريخ النشر:</span>
                            <span class="value">${formatDate(listing.createdAt)}</span>
                        </div>
                    </div>
                    
                    <div class="description-box">
                        <h5>وصف الحساب:</h5>
                        <p>${listing.description || 'لا يوجد وصف'}</p>
                    </div>
                    
                    ${listing.suspendedReason ? `
                    <div class="suspension-box">
                        <h5>سبب التعليق:</h5>
                        <p>${listing.suspendedReason}</p>
                    </div>
                    ` : ''}
                </div>
                <div class="modal-footer">
                    <button class="btn-secondary" onclick="closeModal('p2pListingModal')">إغلاق</button>
                    ${listing.status === 'under_review' ? `
                    <button class="btn-success" onclick="approveP2PListing('${listing.id}')">
                        <i class="fas fa-check"></i> الموافقة
                    </button>
                    <button class="btn-danger" onclick="rejectP2PListing('${listing.id}')">
                        <i class="fas fa-times"></i> الرفض
                    </button>
                    ` : ''}
                </div>
            </div>
        `;
        
        // إنشاء أو تحديث النافذة المنبثقة
        let modal = document.getElementById('p2pListingModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'p2pListingModal';
            modal.className = 'modal';
            document.body.appendChild(modal);
        }
        modal.innerHTML = modalContent;
        
        showModal('p2pListingModal');
        hideLoading();
        
    } catch (error) {
        console.error('Error viewing listing:', error);
        hideLoading();
        showToast('حدث خطأ في عرض التفاصيل', 'error');
    }
}

async function approveP2PListing(listingId) {
    if (!confirm('هل تريد الموافقة على هذا الإعلان؟')) return;
    
    try {
        showLoading();
        
        await db.ref(`p2p_listings/${listingId}`).update({
            status: 'available',
            reviewedAt: Date.now(),
            reviewedBy: currentAdmin.id,
            reviewerName: currentAdmin.name
        });
        
        // تحديث البيانات المحلية
        const listingIndex = p2pData.listings.findIndex(l => l.id === listingId);
        if (listingIndex !== -1) {
            p2pData.listings[listingIndex].status = 'available';
            p2pData.listings[listingIndex].reviewedAt = Date.now();
            p2pData.listings[listingIndex].reviewedBy = currentAdmin.id;
        }
        
        hideLoading();
        showToast('تمت الموافقة على الإعلان', 'success');
        
        // تحديث الواجهة
        updateListingsTab();
        closeModal('p2pListingModal');
        
    } catch (error) {
        console.error('Error approving listing:', error);
        hideLoading();
        showToast('حدث خطأ في الموافقة على الإعلان', 'error');
    }
}

async function rejectP2PListing(listingId) {
    const reason = prompt('يرجى كتابة سبب الرفض:');
    if (!reason) return;
    
    try {
        showLoading();
        
        await db.ref(`p2p_listings/${listingId}`).update({
            status: 'suspended',
            suspendedReason: reason,
            suspendedAt: Date.now(),
            suspendedBy: currentAdmin.id,
            reviewedAt: Date.now(),
            reviewedBy: currentAdmin.id
        });
        
        // تحديث البيانات المحلية
        const listingIndex = p2pData.listings.findIndex(l => l.id === listingId);
        if (listingIndex !== -1) {
            p2pData.listings[listingIndex].status = 'suspended';
            p2pData.listings[listingIndex].suspendedReason = reason;
            p2pData.listings[listingIndex].suspendedAt = Date.now();
        }
        
        hideLoading();
        showToast('تم رفض الإعلان', 'warning');
        
        // تحديث الواجهة
        updateListingsTab();
        closeModal('p2pListingModal');
        
    } catch (error) {
        console.error('Error rejecting listing:', error);
        hideLoading();
        showToast('حدث خطأ في رفض الإعلان', 'error');
    }
}

async function suspendP2PListing(listingId) {
    const reason = prompt('يرجى كتابة سبب التعليق:');
    if (!reason) return;
    
    try {
        showLoading();
        
        await db.ref(`p2p_listings/${listingId}`).update({
            status: 'suspended',
            suspendedReason: reason,
            suspendedAt: Date.now(),
            suspendedBy: currentAdmin.id
        });
        
        // تحديث البيانات المحلية
        const listingIndex = p2pData.listings.findIndex(l => l.id === listingId);
        if (listingIndex !== -1) {
            p2pData.listings[listingIndex].status = 'suspended';
            p2pData.listings[listingIndex].suspendedReason = reason;
            p2pData.listings[listingIndex].suspendedAt = Date.now();
        }
        
        hideLoading();
        showToast('تم تعليق الإعلان', 'warning');
        
        // تحديث الواجهة
        updateListingsTab();
        
    } catch (error) {
        console.error('Error suspending listing:', error);
        hideLoading();
        showToast('حدث خطأ في تعليق الإعلان', 'error');
    }
}

async function deleteP2PListing(listingId) {
    if (!confirm('هل تريد حذف هذا الإعلان نهائياً؟ لا يمكن التراجع عن هذا الإجراء.')) return;
    
    try {
        showLoading();
        
        await db.ref(`p2p_listings/${listingId}`).remove();
        
        // تحديث البيانات المحلية
        p2pData.listings = p2pData.listings.filter(l => l.id !== listingId);
        
        hideLoading();
        showToast('تم حذف الإعلان', 'success');
        
        // تحديث الواجهة
        updateListingsTab();
        
    } catch (error) {
        console.error('Error deleting listing:', error);
        hideLoading();
        showToast('حدث خطأ في حذف الإعلان', 'error');
    }
}

// دوال أساسية للتحكم في الصفحات
function prevListingsPage() {
    if (listingsPage > 1) {
        listingsPage--;
        updateListingsTab();
    }
}

function nextListingsPage() {
    const totalPages = Math.ceil(p2pData.listings.length / 10);
    if (listingsPage < totalPages) {
        listingsPage++;
        updateListingsTab();
    }
}

function prevTransactionsPage() {
    if (transactionsPage > 1) {
        transactionsPage--;
        updateTransactionsTab();
    }
}

function nextTransactionsPage() {
    const totalPages = Math.ceil(p2pData.transactions.length / 10);
    if (transactionsPage < totalPages) {
        transactionsPage++;
        updateTransactionsTab();
    }
}

// =================== تهيئة الصفحة ===================

// تم تهيئة الصفحة في DOMContentLoaded في بداية الملف