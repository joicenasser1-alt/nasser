/**
 * Firebase Configuration for Cavio - Realtime Database
 * This file initializes Firebase and provides order management functions
 */

// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyAnNU7dp6ucI22pjCejPiTaW8KDwpxJ9gg",
  authDomain: "gggggggggggg-2a998.firebaseapp.com",
  databaseURL: "https://gggggggggggg-2a998-default-rtdb.firebaseio.com",
  projectId: "gggggggggggg-2a998",
  storageBucket: "gggggggggggg-2a998.firebasestorage.app",
  messagingSenderId: "408214881157",
  appId: "1:408214881157:web:e9579de1d9ef7a030fbaec",
  measurementId: "G-GVS38XJLGR"
};

// Initialize Firebase (will be called after SDK loads)
let database = null;
let ordersRef = null;

function initFirebase() {
  if (typeof firebase !== 'undefined' && !database) {
    firebase.initializeApp(firebaseConfig);
    database = firebase.database();
    ordersRef = database.ref('orders');
    console.log('✅ Firebase initialized successfully!');
    return true;
  }
  return false;
}

// ===================================
// FIREBASE ORDER MANAGER
// ===================================
const FirebaseOrderManager = {

  // Check if Firebase is ready
  isReady: function () {
    return database !== null && ordersRef !== null;
  },

  // Initialize Firebase (call this after SDK loads)
  init: function () {
    return initFirebase();
  },

  // Push a new order to Firebase
  pushOrder: function (order) {
    return new Promise((resolve, reject) => {
      if (!this.isReady()) {
        reject(new Error('Firebase not initialized'));
        return;
      }

      // Use order ID as key
      const orderRef = ordersRef.child(order.id);
      orderRef.set(order)
        .then(() => {
          console.log('✅ Order pushed to Firebase:', order.id);
          resolve(order.id);
        })
        .catch((error) => {
          console.error('❌ Error pushing order:', error);
          reject(error);
        });
    });
  },

  // Listen to all orders in real-time
  listenToOrders: function (callback, statusFilter = null) {
    if (!this.isReady()) {
      console.error('Firebase not initialized');
      return null;
    }

    ordersRef.on('value', (snapshot) => {
      const orders = [];
      snapshot.forEach((childSnapshot) => {
        const order = childSnapshot.val();
        if (!statusFilter || order.status === statusFilter) {
          orders.push(order);
        }
      });
      // Sort by timestamp (newest first)
      orders.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      callback(orders);
    });

    return ordersRef;
  },

  // Listen to orders with multiple status filters
  listenToOrdersByStatuses: function (callback, statuses = []) {
    if (!this.isReady()) {
      console.error('Firebase not initialized');
      return null;
    }

    ordersRef.on('value', (snapshot) => {
      const orders = [];
      snapshot.forEach((childSnapshot) => {
        const order = childSnapshot.val();
        if (statuses.length === 0 || statuses.includes(order.status)) {
          orders.push(order);
        }
      });
      orders.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      callback(orders);
    });

    return ordersRef;
  },

  // Get all orders once (not real-time)
  getOrders: function () {
    return new Promise((resolve, reject) => {
      if (!this.isReady()) {
        reject(new Error('Firebase not initialized'));
        return;
      }

      ordersRef.once('value')
        .then((snapshot) => {
          const orders = [];
          snapshot.forEach((childSnapshot) => {
            orders.push(childSnapshot.val());
          });
          orders.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
          resolve(orders);
        })
        .catch(reject);
    });
  },

  // Update order status
  updateOrderStatus: function (orderId, newStatus, additionalData = {}) {
    return new Promise((resolve, reject) => {
      if (!this.isReady()) {
        reject(new Error('Firebase not initialized'));
        return;
      }

      const updates = {
        status: newStatus,
        ...additionalData
      };

      ordersRef.child(orderId).update(updates)
        .then(() => {
          console.log('✅ Order status updated:', orderId, '->', newStatus);
          resolve();
        })
        .catch((error) => {
          console.error('❌ Error updating order:', error);
          reject(error);
        });
    });
  },

  // Update specific order fields
  updateOrder: function (orderId, updates) {
    return new Promise((resolve, reject) => {
      if (!this.isReady()) {
        reject(new Error('Firebase not initialized'));
        return;
      }

      ordersRef.child(orderId).update(updates)
        .then(() => {
          console.log('✅ Order updated:', orderId);
          resolve();
        })
        .catch(reject);
    });
  },

  // Get a single order
  getOrder: function (orderId) {
    return new Promise((resolve, reject) => {
      if (!this.isReady()) {
        reject(new Error('Firebase not initialized'));
        return;
      }

      ordersRef.child(orderId).once('value')
        .then((snapshot) => {
          resolve(snapshot.val());
        })
        .catch(reject);
    });
  },

  // Stop listening to orders
  stopListening: function () {
    if (ordersRef) {
      ordersRef.off();
    }
  }
};

// Make FirebaseOrderManager globally available
if (typeof window !== 'undefined') {
  window.FirebaseOrderManager = FirebaseOrderManager;
  window.firebaseConfig = firebaseConfig;
}
