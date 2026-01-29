// Cashier Panel Logic - LocalStorage Version
document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const ordersGrid = document.getElementById('ordersGrid');
    const tabBtns = document.querySelectorAll('.nav-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    const tabTitle = document.getElementById('tabTitle');
    const filterBtns = document.querySelectorAll('.filter-btn');
    const pendingCountEl = document.getElementById('pendingCount');

    // Notification Elements
    const notifOverlay = document.getElementById('notificationOverlay');
    const notifBody = document.getElementById('notifBody');
    const acknowledgeBtn = document.getElementById('acknowledgeBtn');

    // Manual Order Elements
    const manualItemsList = document.getElementById('manualItemsList');
    const manualTotal = document.getElementById('manualTotal');
    const placeManualBtn = document.getElementById('placeManualBtn');

    // Audio context for notification sound
    let audioContext = null;
    let soundInterval = null; // Track the repeating sound interval

    function playNotificationSound() {
        // Clear any existing interval first
        if (soundInterval) {
            clearInterval(soundInterval);
        }

        const playOnce = () => {
            try {
                if (!audioContext) {
                    audioContext = new (window.AudioContext || window.webkitAudioContext)();
                }

                // Resume context if suspended (browser requirement)
                if (audioContext.state === 'suspended') {
                    audioContext.resume();
                }

                // Create a beep sound sequence
                const playBeep = (frequency, startTime, duration) => {
                    const oscillator = audioContext.createOscillator();
                    const gainNode = audioContext.createGain();

                    oscillator.connect(gainNode);
                    gainNode.connect(audioContext.destination);

                    oscillator.frequency.value = frequency;
                    oscillator.type = 'sine';

                    gainNode.gain.setValueAtTime(0.3, startTime);
                    gainNode.gain.exponentialRampToValueAtTime(0.01, startTime + duration);

                    oscillator.start(startTime);
                    oscillator.stop(startTime + duration);
                };

                const now = audioContext.currentTime;
                // Play 3 beeps
                playBeep(880, now, 0.15);
                playBeep(880, now + 0.2, 0.15);
                playBeep(1100, now + 0.4, 0.3);

            } catch (e) {
                console.log('Audio play failed:', e);
            }
        };

        // Play immediately
        playOnce();

        // Repeat every 2 seconds until stopped
        soundInterval = setInterval(playOnce, 2000);
    }

    function stopNotificationSound() {
        if (soundInterval) {
            clearInterval(soundInterval);
            soundInterval = null;
        }
    }

    let manualOrderItems = [];
    let currentFilter = 'all';
    let lastOrderCount = 0;
    let firebaseOrders = []; // Store orders from Firebase
    let useFirebase = false; // Flag to track if Firebase is available

    // ===================================
    // FIREBASE INITIALIZATION
    // ===================================
    if (window.FirebaseOrderManager) {
        window.FirebaseOrderManager.init();
        useFirebase = window.FirebaseOrderManager.isReady();

        if (useFirebase) {
            console.log('✅ Cashier: Firebase connected!');
            // Listen to orders from Firebase in real-time
            window.FirebaseOrderManager.listenToOrders((orders) => {
                firebaseOrders = orders;
                renderOrders();
                checkForNewOrders();
            });
        }
    }

    // ===================================
    // TAB NAVIGATION
    // ===================================
    const tabTitles = {
        'orders': 'Active Orders',
        'notifications': 'Notification History',
        'manual': 'Manual Order'
    };

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.dataset.tab;

            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));

            btn.classList.add('active');
            document.getElementById(tabId + 'Tab').classList.add('active');
            tabTitle.textContent = tabTitles[tabId] || 'Active Orders';

            // If opening notifications tab, render and mark as viewed
            if (tabId === 'notifications') {
                renderNotifications();
            }
        });
    });

    // ===================================
    // FILTER NAVIGATION
    // ===================================
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilter = btn.dataset.filter;
            renderOrders();
        });
    });

    // ===================================
    // ORDER MANAGEMENT
    // ===================================
    function getOrders() {
        // Use Firebase orders if available, otherwise fallback to localStorage
        if (useFirebase && firebaseOrders.length > 0) {
            return firebaseOrders;
        }
        return JSON.parse(localStorage.getItem('cavioOrders')) || [];
    }

    function saveOrders(orders) {
        // Save to localStorage as backup
        localStorage.setItem('cavioOrders', JSON.stringify(orders));
    }

    function renderOrders() {
        let orders = getOrders();

        // Filter orders
        if (currentFilter !== 'all') {
            orders = orders.filter(o => o.status === currentFilter);
        }

        // Sort by timestamp (newest first)
        orders.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

        // Update pending count
        const pendingCount = getOrders().filter(o => o.status === 'pending_cashier').length;
        pendingCountEl.querySelector('.count-number').textContent = pendingCount;

        if (orders.length === 0) {
            ordersGrid.innerHTML = '<div class="no-orders"><p>📋 No orders found</p></div>';
            return;
        }

        ordersGrid.innerHTML = orders.map(order => {
            const orderType = order.customer?.orderType || 'dinein';
            const tableNumber = order.customer?.tableNumber || '';
            const itemsCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
            const orderDate = formatReceiptDate(order.timestamp || order.date);

            return `
                <div class="receipt-card ${order.status}" id="card-${order.id}">
                    <!-- Receipt Header -->
                    <div class="receipt-header">
                        <div class="receipt-copy">Copy</div>
                        <div class="receipt-logo">CAVIO</div>
                    </div>
                    
                    <!-- Receipt Info Table -->
                    <table class="receipt-info-table">
                        <tr>
                            <td class="info-label">تاريخ</td>
                            <td class="info-value" colspan="3">${orderDate}</td>
                        </tr>
                        <tr>
                            <td class="info-label">الاصناف</td>
                            <td class="info-value">${itemsCount}</td>
                            <td class="info-label">رقم الطلب</td>
                            <td class="info-value">${order.id}</td>
                        </tr>
                    </table>
                    
                    <!-- Customer Info -->
                    <table class="receipt-customer-table">
                        <tr>
                            <td class="info-label">العميل</td>
                            <td class="info-value">${order.customer?.name || 'Walk-in'}</td>
                        </tr>
                        <tr>
                            <td class="info-label">تليفون</td>
                            <td class="info-value">${order.customer?.phone || 'N/A'}</td>
                        </tr>
                        <tr>
                            <td class="info-label">${orderType === 'delivery' ? 'عنوان' : 'الطاولة'}</td>
                            <td class="info-value">${orderType === 'delivery' ? (order.customer?.address || 'N/A') : (tableNumber || 'N/A')}</td>
                        </tr>
                        <tr>
                            <td class="info-label">كاشير</td>
                            <td class="info-value">Admin</td>
                        </tr>
                    </table>
                    
                    <!-- Items Table -->
                    <div class="receipt-items-section">
                        <div class="items-title">بيانات الصنف</div>
                        <table class="receipt-items-table">
                            <thead>
                                <tr>
                                    <th>الاجمالي</th>
                                    <th>السعر</th>
                                    <th>العدد</th>
                                    <th>الصنف</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${order.items.map(item => `
                                    <tr>
                                        <td>${(item.price * item.quantity).toFixed(2)}</td>
                                        <td>${item.price.toFixed(2)}</td>
                                        <td>${item.quantity}</td>
                                        <td class="item-name-cell">${item.name}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                    
                    <!-- Totals -->
                    <div class="receipt-totals">
                        <div class="receipt-row">
                            <span>طريقة الدفع</span>
                            <span>${order.payment === 'cash' ? 'كاش' : 'فيزا'}</span>
                        </div>
                        ${order.deliveryFee > 0 ? `
                        <div class="receipt-row">
                            <span>التوصيل</span>
                            <span>${order.deliveryFee.toFixed(2)}</span>
                        </div>
                        ` : ''}
                        <div class="receipt-row total-row">
                            <span>الاجمالي</span>
                            <span>${order.total.toFixed(2)}</span>
                        </div>
                    </div>
                    
                    <!-- Final Total -->
                    <div class="receipt-final-total">
                        <span>المصافي</span>
                        <span class="final-amount">${order.total.toFixed(2)}</span>
                    </div>
                    
                    <!-- Status & Actions -->
                    <div class="receipt-status">
                        <div class="status-label status-${order.status}">${getStatusLabel(order.status)}</div>
                        <div class="receipt-actions">
                            ${getActionButtons(order)}
                        </div>
                    </div>
                    
                    <!-- Receipt Footer -->
                    <div class="receipt-footer">
                        <div class="receipt-brand">CAVIO</div>
                        <div class="receipt-address">بورسعيد - بورفؤاد - شارع الجمهورية</div>
                        <div class="receipt-phone">01228035038</div>
                    </div>
                </div>
            `;
        }).join('');
    }

    function getStatusLabel(status) {
        const labels = {
            'pending_cashier': '⏳ Waiting for Cashier',
            'preparing': '👨‍🍳 Preparing',
            'ready_for_pickup': '✅ Ready from Kitchen',
            'on_the_way': '🚴 On The Way',
            'delivered': '✅ Delivered'
        };
        return labels[status] || status;
    }

    function getActionButtons(order) {
        const orderType = order.customer?.orderType || 'dinein';

        switch (order.status) {
            case 'pending_cashier':
                return `<button class="btn btn-primary btn-large" onclick="sendToKitchen('${order.id}')">🍳 Send to Kitchen</button>`;

            case 'preparing':
                return `<span class="status-badge preparing">👨‍🍳 Kitchen is preparing...</span>`;

            case 'ready_for_pickup':
                if (orderType === 'delivery') {
                    return `<button class="btn btn-warning btn-large" onclick="updateStatus('${order.id}', 'on_the_way')">🚴 Out for Delivery</button>`;
                } else {
                    return `<button class="btn btn-success btn-large" onclick="updateStatus('${order.id}', 'delivered')">✅ Mark as Served</button>`;
                }

            case 'on_the_way':
                return `<button class="btn btn-success" onclick="updateStatus('${order.id}', 'delivered')">✅ Mark Delivered</button>`;

            case 'delivered':
                return `<span class="completed-badge">✓ Completed</span>
                        <button class="btn btn-print" onclick="printReceipt('${order.id}')">🖨️ Print Receipt</button>`;

            default:
                return '';
        }
    }

    function formatDate(timestamp) {
        if (!timestamp) return 'N/A';
        const date = typeof timestamp === 'number' ? new Date(timestamp) : new Date(timestamp);
        return date.toLocaleString('en-EG', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    function formatReceiptDate(timestamp) {
        if (!timestamp) return 'N/A';
        const date = typeof timestamp === 'number' ? new Date(timestamp) : new Date(timestamp);
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const dayName = days[date.getDay()];
        const day = date.getDate();
        const month = date.toLocaleString('en', { month: 'long' });
        const year = date.getFullYear();
        const time = date.toLocaleTimeString('en-EG', { hour: '2-digit', minute: '2-digit' });
        return `${dayName}, ${day} ${month}, ${year} ${time}`;
    }

    // ===================================
    // RECEIPT PRINTING FUNCTION
    // ===================================
    function printReceipt(order) {
        const orderType = order.customer?.orderType || 'dinein';
        const tableNumber = order.customer?.tableNumber || '';
        const orderDate = formatReceiptDate(order.timestamp || order.date);
        const itemsCount = order.items.reduce((sum, item) => sum + item.quantity, 0);

        // Create print-specific styles for thermal receipt printer (80mm width)
        const printContent = `
            <!DOCTYPE html>
            <html lang="ar" dir="rtl">
            <head>
                <meta charset="UTF-8">
                <title>Receipt - ${order.id}</title>
                <style>
                    * {
                        margin: 0;
                        padding: 0;
                        box-sizing: border-box;
                    }
                    body {
                        font-family: 'Courier New', monospace;
                        font-size: 12px;
                        width: 80mm;
                        max-width: 80mm;
                        padding: 5mm;
                        background: white;
                        color: black;
                    }
                    .receipt-container {
                        width: 100%;
                    }
                    .header {
                        text-align: center;
                        border-bottom: 2px dashed #000;
                        padding-bottom: 8px;
                        margin-bottom: 8px;
                    }
                    .logo {
                        font-size: 24px;
                        font-weight: bold;
                        letter-spacing: 3px;
                    }
                    .subtitle {
                        font-size: 10px;
                        margin-top: 3px;
                    }
                    .info-section {
                        border-bottom: 1px dashed #000;
                        padding: 8px 0;
                    }
                    .info-row {
                        display: flex;
                        justify-content: space-between;
                        margin: 3px 0;
                    }
                    .info-label {
                        font-weight: bold;
                    }
                    .items-section {
                        padding: 8px 0;
                        border-bottom: 1px dashed #000;
                    }
                    .items-header {
                        display: flex;
                        justify-content: space-between;
                        font-weight: bold;
                        border-bottom: 1px solid #000;
                        padding-bottom: 5px;
                        margin-bottom: 5px;
                    }
                    .item-row {
                        display: flex;
                        justify-content: space-between;
                        margin: 4px 0;
                    }
                    .item-name {
                        flex: 2;
                        text-align: right;
                    }
                    .item-qty {
                        flex: 0.5;
                        text-align: center;
                    }
                    .item-price {
                        flex: 1;
                        text-align: left;
                    }
                    .totals-section {
                        padding: 8px 0;
                        border-bottom: 2px dashed #000;
                    }
                    .total-row {
                        display: flex;
                        justify-content: space-between;
                        margin: 3px 0;
                    }
                    .grand-total {
                        font-size: 16px;
                        font-weight: bold;
                        margin-top: 8px;
                        padding-top: 8px;
                        border-top: 2px solid #000;
                    }
                    .footer {
                        text-align: center;
                        padding-top: 10px;
                        font-size: 10px;
                    }
                    .footer-brand {
                        font-size: 14px;
                        font-weight: bold;
                        margin-bottom: 5px;
                    }
                    .thank-you {
                        margin-top: 10px;
                        font-size: 12px;
                        font-weight: bold;
                    }
                    @media print {
                        body {
                            width: 80mm;
                            margin: 0;
                            padding: 3mm;
                        }
                        @page {
                            size: 80mm auto;
                            margin: 0;
                        }
                    }
                </style>
            </head>
            <body>
                <div class="receipt-container">
                    <!-- Header -->
                    <div class="header">
                        <div class="logo">CAVIO</div>
                        <div class="subtitle">Café & Restaurant</div>
                    </div>

                    <!-- Order Info -->
                    <div class="info-section">
                        <div class="info-row">
                            <span>رقم الطلب:</span>
                            <span>${order.id}</span>
                        </div>
                        <div class="info-row">
                            <span>التاريخ:</span>
                            <span>${orderDate}</span>
                        </div>
                        <div class="info-row">
                            <span>العميل:</span>
                            <span>${order.customer?.name || 'Walk-in'}</span>
                        </div>
                        <div class="info-row">
                            <span>تليفون:</span>
                            <span>${order.customer?.phone || 'N/A'}</span>
                        </div>
                        <div class="info-row">
                            <span>نوع الطلب:</span>
                            <span>${orderType === 'delivery' ? 'توصيل' : orderType === 'takeaway' ? 'تيك أواي' : 'داخلي'}</span>
                        </div>
                        ${orderType === 'dinein' || orderType === 'takeaway' ? `
                        <div class="info-row">
                            <span>الطاولة:</span>
                            <span>${tableNumber || 'N/A'}</span>
                        </div>
                        ` : ''}
                        ${orderType === 'delivery' ? `
                        <div class="info-row">
                            <span>العنوان:</span>
                            <span>${order.customer?.address || 'N/A'}</span>
                        </div>
                        ` : ''}
                    </div>

                    <!-- Items -->
                    <div class="items-section">
                        <div class="items-header">
                            <span class="item-price">الإجمالي</span>
                            <span class="item-qty">العدد</span>
                            <span class="item-name">الصنف</span>
                        </div>
                        ${order.items.map(item => `
                            <div class="item-row">
                                <span class="item-price">${(item.price * item.quantity).toFixed(2)}</span>
                                <span class="item-qty">${item.quantity}</span>
                                <span class="item-name">${item.name}</span>
                            </div>
                        `).join('')}
                    </div>

                    <!-- Totals -->
                    <div class="totals-section">
                        <div class="total-row">
                            <span>عدد الأصناف:</span>
                            <span>${itemsCount}</span>
                        </div>
                        <div class="total-row">
                            <span>طريقة الدفع:</span>
                            <span>${order.payment === 'cash' ? 'كاش' : 'فيزا'}</span>
                        </div>
                        ${order.deliveryFee > 0 ? `
                        <div class="total-row">
                            <span>رسوم التوصيل:</span>
                            <span>${order.deliveryFee.toFixed(2)} EGP</span>
                        </div>
                        ` : ''}
                        <div class="total-row grand-total">
                            <span>الإجمالي:</span>
                            <span>${order.total.toFixed(2)} EGP</span>
                        </div>
                    </div>

                    <!-- Footer -->
                    <div class="footer">
                        <div class="footer-brand">CAVIO</div>
                        <div>بورسعيد - بورفؤاد - شارع الجمهورية</div>
                        <div>📞 01228035038</div>
                        <div class="thank-you">✨ شكراً لزيارتكم ✨</div>
                    </div>
                </div>

                <script>
                    // Auto-print when page loads
                    window.onload = function() {
                        window.print();
                        // Close window after printing (optional - depends on browser settings)
                        setTimeout(function() {
                            window.close();
                        }, 1000);
                    };
                </script>
            </body>
            </html>
        `;

        // Open new window for printing
        const printWindow = window.open('', '_blank', 'width=400,height=600');
        if (printWindow) {
            printWindow.document.write(printContent);
            printWindow.document.close();
        } else {
            alert('⚠️ Please allow pop-ups to print receipts!');
        }
    }

    // Make printReceipt available globally
    window.printReceipt = (orderId) => {
        const orders = getOrders();
        const order = orders.find(o => o.id === orderId);
        if (order) {
            printReceipt(order);
        }
    };

    // Global action handlers
    window.updateStatus = (orderId, newStatus) => {
        // Update in Firebase
        if (useFirebase && window.FirebaseOrderManager) {
            window.FirebaseOrderManager.updateOrderStatus(orderId, newStatus)
                .then(() => {
                    console.log('✅ Status updated in Firebase:', orderId, '->', newStatus);
                    // Auto-print receipt when order is marked as delivered/served
                    if (newStatus === 'delivered') {
                        const order = firebaseOrders.find(o => o.id === orderId);
                        if (order) printReceipt(order);
                    }
                })
                .catch((error) => console.error('❌ Firebase update error:', error));
        } else {
            // Fallback to localStorage
            const orders = getOrders();
            const orderIndex = orders.findIndex(o => o.id === orderId);
            if (orderIndex !== -1) {
                const order = orders[orderIndex];
                orders[orderIndex].status = newStatus;
                saveOrders(orders);
                if (newStatus === 'delivered') {
                    printReceipt(order);
                }
                renderOrders();
            }
        }
    };

    window.sendToKitchen = (orderId) => {
        // Update in Firebase
        if (useFirebase && window.FirebaseOrderManager) {
            window.FirebaseOrderManager.updateOrder(orderId, {
                status: 'preparing',
                sentToKitchenAt: Date.now()
            })
                .then(() => console.log('✅ Order sent to kitchen via Firebase:', orderId))
                .catch((error) => console.error('❌ Firebase error:', error));
        } else {
            // Fallback to localStorage
            const orders = getOrders();
            const orderIndex = orders.findIndex(o => o.id === orderId);
            if (orderIndex !== -1) {
                orders[orderIndex].status = 'preparing';
                orders[orderIndex].sentToKitchenAt = Date.now();
                saveOrders(orders);
                renderOrders();
            }
        }
    };

    // ===================================
    // NOTIFICATION SYSTEM
    // ===================================
    let acknowledgedReadyOrders = new Set();

    function checkForNewOrders() {
        const orders = getOrders();
        const pendingOrders = orders.filter(o => o.status === 'pending_cashier' && !o.acknowledged);

        if (pendingOrders.length > 0) {
            // Show notification for the first unacknowledged order
            showNotification(pendingOrders[0], 'new');
        } else {
            // Check for ready orders from kitchen
            checkForReadyOrders();
        }
    }

    function checkForReadyOrders() {
        const orders = getOrders();
        const readyOrders = orders.filter(o =>
            o.status === 'ready_for_pickup' &&
            o.kitchenReady &&
            !acknowledgedReadyOrders.has(o.id)
        );

        if (readyOrders.length > 0) {
            showNotification(readyOrders[0], 'ready');
        }
    }

    function showNotification(order, notificationType = 'new') {
        const orderType = order.customer?.orderType || 'dinein';
        const locationLabel = order.customer?.deliveryLocation === 'portsaid' ? 'Port Said' :
            order.customer?.deliveryLocation === 'portfouad' ? 'Port Fouad' : 'Dine In';

        if (notificationType === 'ready') {
            // Kitchen ready notification
            notifBody.innerHTML = `
                <div class="notif-ready-banner">🍳 ORDER READY FROM KITCHEN! 🍳</div>
                <div class="notif-order-id">Order #${order.id}</div>
                <div class="notif-row"><strong>Type:</strong> ${orderType === 'delivery' ? '🚴 Delivery' : '🍽️ Dine In'}</div>
                <div class="notif-items">
                    <strong>Items:</strong>
                    <ul>${order.items.map(i => `<li>${i.name} x${i.quantity}</li>`).join('')}</ul>
                </div>
                <div class="notif-action-hint">
                    ${orderType === 'delivery' ? '👆 Ready for delivery dispatch' : '👆 Ready to serve customer'}
                </div>
            `;
            notifOverlay.dataset.notifType = 'ready';
        } else {
            // New order notification
            notifBody.innerHTML = `
                <div class="notif-order-id">Order #${order.id}</div>
                <div class="notif-row"><strong>Customer:</strong> ${order.customer?.name || 'Walk-in'}</div>
                <div class="notif-row"><strong>Phone:</strong> ${order.customer?.phone || 'N/A'}</div>
                <div class="notif-row"><strong>Type:</strong> ${orderType === 'delivery' ? '🚴 Delivery - ' + locationLabel : '🍽️ Dine In'}</div>
                ${orderType === 'delivery' ? `<div class="notif-row"><strong>Address:</strong> ${order.customer?.address || 'N/A'}</div>` : ''}
                <div class="notif-items">
                    <strong>Items:</strong>
                    <ul>${order.items.map(i => `<li>${i.name} x${i.quantity} - ${(i.price * i.quantity).toFixed(2)} EGP</li>`).join('')}</ul>
                </div>
                <div class="notif-total">
                    <strong>Total:</strong> ${order.total.toFixed(2)} EGP
                    ${order.deliveryFee > 0 ? `(includes ${order.deliveryFee} EGP delivery)` : ''}
                </div>
                <div class="notif-time">${formatDate(order.timestamp)}</div>
            `;
            notifOverlay.dataset.notifType = 'new';
        }

        notifOverlay.classList.add('active');

        // Play notification sound
        playNotificationSound();

        // Store current order ID for acknowledgment
        notifOverlay.dataset.orderId = order.id;

        // Save notification to history
        saveNotification(order, notificationType);
    }

    acknowledgeBtn.addEventListener('click', () => {
        const orderId = notifOverlay.dataset.orderId;
        const notifType = notifOverlay.dataset.notifType;

        const orders = getOrders();
        const orderIndex = orders.findIndex(o => o.id === orderId);

        if (orderIndex !== -1) {
            if (notifType === 'ready') {
                // Mark ready order as acknowledged by cashier
                acknowledgedReadyOrders.add(orderId);
            } else {
                // Mark new order as acknowledged
                orders[orderIndex].acknowledged = true;
                saveOrders(orders);
            }
        }

        notifOverlay.classList.remove('active');

        // Stop the notification sound
        stopNotificationSound();

        renderOrders();

        // Check if there are more pending orders
        setTimeout(checkForNewOrders, 500);
    });

    // ===================================
    // MANUAL ORDER LOGIC
    // ===================================

    // All products data (3 items per category)
    const allProducts = [
        // Coffee (3 items)
        { id: 101, name: 'Latte Art', price: 45.00, category: 'coffee', badge: 'Popular', desc: 'Rich, bold espresso with chocolate notes.', image: '../image/Hotcoffee/latte_art.jpg', icon: '☕' },
        { id: 102, name: 'Double Espresso', price: 55.00, category: 'coffee', desc: 'Two shots of premium espresso.', image: '../image/Hotcoffee/two_cups.jpg', icon: '☕' },
        { id: 103, name: 'Small Latte', price: 40.00, category: 'coffee', badge: 'Best Seller', desc: 'Espresso with steamed milk.', image: '../image/Hotcoffee/small_latte.jpg', icon: '☕' },

        // Drinks (3 items)
        { id: 201, name: 'Americano', price: 40.00, category: 'drinks', desc: 'Bold espresso with hot water.', image: '../image/Drinks/americano_cashier.jpg', icon: '☕' },
        { id: 202, name: 'Hot Chocolate', price: 47.50, category: 'drinks', badge: 'Popular', desc: 'Premium Belgian chocolate.', image: '../image/Drinks/hotchoco_cashier.jpg', icon: '🍫' },
        { id: 203, name: 'Hot Chocolate Marshmallow', price: 55.00, category: 'drinks', desc: 'Hot chocolate with fluffy marshmallows.', image: '../image/Drinks/marshmallow_cashier.jpg', icon: '🍫' },

        // Food (3 items)
        { id: 301, name: 'Brownies Mix', price: 55.00, category: 'food', desc: 'Assorted chocolate and vanilla brownies.', image: '../image/Food/brownies_cashier.jpg', icon: '🍫' },
        { id: 302, name: 'Chocolate Box', price: 75.00, category: 'food', badge: 'Popular', desc: 'Layered chocolate dessert with cereal.', image: '../image/Food/choco_box_cashier.jpg', icon: '🍰' },
        { id: 303, name: 'Strawberry Cheesecake', price: 85.00, category: 'food', badge: 'Best Seller', desc: 'Creamy cheesecake with strawberry sauce.', image: '../image/Food/strawberry_cake_cashier.jpg', icon: '🍓' },

        // Desserts (3 items)
        { id: 401, name: 'Chocolate Waffle Sundae', price: 85.00, category: 'desserts', badge: "Chef's Pick", desc: 'Waffle with chocolate sauce and ice cream.', image: '../image/Desserts/waffle_choco_cashier.jpg', icon: '🧇' },
        { id: 402, name: 'Classic Waffle', price: 60.00, category: 'desserts', badge: 'Popular', desc: 'Golden crispy Belgian waffle.', image: '../image/Desserts/waffle_plain1_cashier.jpg', icon: '🧇' },
        { id: 403, name: 'Belgian Waffle', price: 65.00, category: 'desserts', desc: 'Traditional light and fluffy waffle.', image: '../image/Desserts/waffle_plain2_cashier.jpg', icon: '🧇' },
    ];

    const manualMenuGrid = document.getElementById('manualMenuGrid');
    const manualTable = document.getElementById('manualTable');
    const manualCategoryTabs = document.getElementById('manualCategoryTabs');
    let currentManualCategory = 'coffee';

    // Render menu products for manual order
    function renderManualMenu(category = 'coffee') {
        if (!manualMenuGrid) return;

        const filteredProducts = allProducts.filter(p => p.category === category);

        manualMenuGrid.innerHTML = filteredProducts.map(product => {
            // Use image if available, otherwise use gradient
            const bgStyle = product.image
                ? `background-image: url('${product.image}'); background-size: cover; background-position: center;`
                : `background: ${product.gradient};`;

            return `
            <div class="manual-product-card" onclick="addManualProduct(${product.id})">
                <div class="product-card-image" style="${bgStyle}">
                    ${product.badge ? `<span class="product-badge">${product.badge}</span>` : ''}
                </div>
                <div class="product-card-content">
                    <h4>${product.name}</h4>
                    <p class="product-desc">${product.desc}</p>
                    <div class="product-price-row">
                        <span class="product-price">${product.price.toFixed(2)} EGP</span>
                        <button class="add-product-btn">+ Add</button>
                    </div>
                </div>
            </div>
        `}).join('');
    }

    // Add product to manual order
    window.addManualProduct = (productId) => {
        const product = allProducts.find(p => p.id === productId);
        if (!product) return;

        const existingItem = manualOrderItems.find(item => item.id === productId);
        if (existingItem) {
            existingItem.quantity++;
        } else {
            manualOrderItems.push({
                id: productId,
                name: product.name,
                price: product.price,
                quantity: 1
            });
        }
        renderManualOrder();
    };

    // Category tab switching
    if (manualCategoryTabs) {
        manualCategoryTabs.addEventListener('click', (e) => {
            if (e.target.classList.contains('cat-tab')) {
                document.querySelectorAll('.cat-tab').forEach(t => t.classList.remove('active'));
                e.target.classList.add('active');
                currentManualCategory = e.target.dataset.category;
                renderManualMenu(currentManualCategory);
            }
        });
    }

    function renderManualOrder() {
        if (manualOrderItems.length === 0) {
            manualItemsList.innerHTML = '<p class="empty-list">No items added yet</p>';
        } else {
            manualItemsList.innerHTML = manualOrderItems.map((item, idx) => `
                <div class="manual-item-row">
                    <div class="item-info">
                        <span class="item-name">${item.name}</span>
                        <div class="item-qty-controls">
                            <button class="qty-btn" onclick="updateManualQty(${idx}, -1)">−</button>
                            <span class="qty-value">${item.quantity}</span>
                            <button class="qty-btn" onclick="updateManualQty(${idx}, 1)">+</button>
                        </div>
                    </div>
                    <div class="item-actions">
                        <span class="item-total">${(item.price * item.quantity).toFixed(2)} EGP</span>
                        <button class="btn-remove" onclick="removeManualItem(${idx})">✕</button>
                    </div>
                </div>
            `).join('');
        }

        const total = manualOrderItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
        manualTotal.textContent = `${total.toFixed(2)} EGP`;
        placeManualBtn.disabled = manualOrderItems.length === 0;
    }

    window.updateManualQty = (index, change) => {
        if (manualOrderItems[index]) {
            manualOrderItems[index].quantity += change;
            if (manualOrderItems[index].quantity <= 0) {
                manualOrderItems.splice(index, 1);
            }
            renderManualOrder();
        }
    };

    window.removeManualItem = (index) => {
        manualOrderItems.splice(index, 1);
        renderManualOrder();
    };

    placeManualBtn.addEventListener('click', () => {
        const tableNumber = manualTable ? manualTable.value : '';

        if (!tableNumber) {
            alert('⚠️ Please select a table number!');
            return;
        }

        const orderId = 'ORD-' + Math.random().toString(36).substr(2, 5).toUpperCase();
        const total = manualOrderItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);

        const order = {
            id: orderId,
            customer: {
                name: tableNumber === 'takeaway' ? 'Takeaway Customer' : `Table ${tableNumber}`,
                phone: 'N/A',
                orderType: 'dinein',
                tableNumber: tableNumber
            },
            items: manualOrderItems.map(item => ({
                name: item.name,
                price: item.price,
                quantity: item.quantity
            })),
            subtotal: total,
            deliveryFee: 0,
            total: total,
            payment: 'cash',
            status: 'preparing', // Manual orders go directly to kitchen
            acknowledged: true,
            timestamp: Date.now(),
            date: new Date().toISOString()
        };

        const orders = getOrders();
        orders.unshift(order);
        saveOrders(orders);

        // Reset manual order
        manualOrderItems = [];
        if (manualTable) manualTable.value = '';
        renderManualOrder();

        // Show success message
        const tableLabel = tableNumber === 'takeaway' ? 'Takeaway' : `Table ${tableNumber}`;
        alert(`✅ Order ${orderId} for ${tableLabel} sent to kitchen!`);

        // Switch to orders tab
        document.querySelector('[data-tab="orders"]').click();
    });

    // Initialize manual menu on load
    renderManualMenu('coffee');
    renderManualOrder();

    // ===================================
    // POLLING FOR NEW ORDERS
    // ===================================
    function startPolling() {
        // Check for new orders every 2 seconds
        setInterval(() => {
            const orders = getOrders();
            const currentOrderCount = orders.length;

            // If new order detected
            if (currentOrderCount > lastOrderCount) {
                checkForNewOrders();
            }

            lastOrderCount = currentOrderCount;
            renderOrders();
        }, 2000);
    }

    // Listen for localStorage changes from other tabs (instant detection)
    window.addEventListener('storage', (e) => {
        if (e.key === 'cavioOrders') {
            console.log('New order detected from another tab!');
            renderOrders();
            checkForNewOrders();
        }
    });

    // Initial render
    renderOrders();
    renderManualOrder();
    lastOrderCount = getOrders().length;

    // Check for pending orders on load
    checkForNewOrders();

    // Start polling
    startPolling();

    // ===================================
    // NOTIFICATIONS HISTORY SYSTEM
    // ===================================
    function getNotifications() {
        return JSON.parse(localStorage.getItem('cavioNotifications')) || [];
    }

    function saveNotifications(notifications) {
        localStorage.setItem('cavioNotifications', JSON.stringify(notifications));
    }

    function saveNotification(order, type) {
        const notifications = getNotifications();
        const notification = {
            id: 'NOTIF-' + Date.now(),
            orderId: order.id,
            type: type, // 'new' or 'ready'
            customerName: order.customer?.name || 'Walk-in',
            orderType: order.customer?.orderType || 'dinein',
            total: order.total,
            itemsCount: order.items?.length || 0,
            timestamp: Date.now(),
            viewed: false
        };
        notifications.unshift(notification);
        saveNotifications(notifications);
        updateNotificationBadge();
    }

    function renderNotifications() {
        const notificationsList = document.getElementById('notificationsList');
        if (!notificationsList) return;

        const notifications = getNotifications();

        if (notifications.length === 0) {
            notificationsList.innerHTML = '<div class="no-notifications"><p>📭 No notifications yet</p></div>';
            return;
        }

        notificationsList.innerHTML = notifications.map(notif => {
            const typeIcon = notif.type === 'ready' ? '🍳' : '🔔';
            const typeText = notif.type === 'ready' ? 'Order Ready' : 'New Order';
            const viewedClass = notif.viewed ? 'viewed' : 'unread';
            const orderTypeIcon = notif.orderType === 'delivery' ? '🚴' : '🍽️';

            return `
                <div class="notification-item ${viewedClass}" data-id="${notif.id}">
                    <div class="notif-icon">${typeIcon}</div>
                    <div class="notif-content">
                        <div class="notif-title">${typeText} - ${notif.orderId}</div>
                        <div class="notif-meta">
                            <span>${orderTypeIcon} ${notif.customerName}</span>
                            <span>💰 ${notif.total?.toFixed(2) || 0} EGP</span>
                            <span>📦 ${notif.itemsCount} items</span>
                        </div>
                        <div class="notif-time">${formatDate(notif.timestamp)}</div>
                    </div>
                    <div class="notif-status">
                        ${notif.viewed ? '✅ Viewed' : '🔵 New'}
                    </div>
                </div>
            `;
        }).join('');

        // Mark all as viewed
        markAllNotificationsViewed();
    }

    function markAllNotificationsViewed() {
        const notifications = getNotifications();
        notifications.forEach(n => n.viewed = true);
        saveNotifications(notifications);
        updateNotificationBadge();
    }

    function updateNotificationBadge() {
        const notifications = getNotifications();
        const unreadCount = notifications.filter(n => !n.viewed).length;
        const notifBtn = document.querySelector('[data-tab="notifications"]');
        if (notifBtn) {
            if (unreadCount > 0) {
                notifBtn.innerHTML = `🔔 Notifications <span class="badge">${unreadCount}</span>`;
            } else {
                notifBtn.innerHTML = '🔔 Notifications';
            }
        }
    }

    // Clear all notifications
    const clearAllNotifsBtn = document.getElementById('clearAllNotifsBtn');
    if (clearAllNotifsBtn) {
        clearAllNotifsBtn.addEventListener('click', () => {
            if (confirm('هل تريد مسح جميع التنبيهات؟')) {
                localStorage.removeItem('cavioNotifications');
                renderNotifications();
                updateNotificationBadge();
            }
        });
    }

    // Initial notification badge update
    updateNotificationBadge();
});
