// Import Firebase SDK Modules
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { 
    getAuth, 
    signInWithEmailAndPassword, 
    createUserWithEmailAndPassword, 
    onAuthStateChanged, 
    signOut 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { 
    getFirestore, 
    doc, 
    setDoc, 
    getDoc, 
    collection, 
    addDoc, 
    getDocs, 
    query, 
    orderBy, 
    limit, 
    updateDoc, 
    increment 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// ====== REPLACE THIS CONFIG WITH YOUR FIREBASE PROJECT CREDENTIALS ======
const firebaseConfig = {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_AUTH_DOMAIN",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_STORAGE_BUCKET",
    messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
    appId: "YOUR_APP_ID"
};

// Initialize Core App Connections
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Global State Trackers
let currentUser = null;

// --- VIEW CONTROLLER ---
window.showView = function(viewId) {
    document.querySelectorAll('.sub-view').forEach(v => v.classList.add('d-none'));
    const target = document.getElementById(viewId);
    if(target) target.classList.remove('d-none');
    
    // View Context loading triggers
    if(viewId === 'home-feed') loadFeed();
    if(viewId === 'profile-view') loadProfile();
    if(viewId === 'leaderboard-view') loadLeaderboard();
};

// --- AUTHENTICATION STATE WATCHER ---
onAuthStateChanged(auth, async (user) => {
    const authScreen = document.getElementById('auth-screen');
    const appScreen = document.getElementById('app-screen');
    
    if (user) {
        currentUser = user;
        authScreen.classList.add('d-none');
        appScreen.classList.remove('d-none');
        showView('home-feed');
    } else {
        currentUser = null;
        appScreen.classList.add('d-none');
        authScreen.classList.remove('d-none');
    }
});

// --- AUTH LOGIC (Sign up / Login Combined Handler) ---
document.getElementById('auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('auth-email').value;
    const password = document.getElementById('auth-password').value;
    const username = document.getElementById('auth-username').value.trim().toLowerCase();
    const errorEl = document.getElementById('auth-error');
    errorEl.innerText = "";

    try {
        if (username) {
            // Flow: Account Creation
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;
            
            // Build out Users database blueprint mapping
            await setDoc(doc(db, "users", user.uid), {
                username: username,
                avatar: "🐱",
                coins: 100, // Starting Welcome Gift Coins
                createdAt: new Date()
            });
        } else {
            // Flow: Simple Sign In
            await signInWithEmailAndPassword(auth, email, password);
        }
    } catch (err) {
        errorEl.innerText = err.message;
    }
});

document.getElementById('logout-btn').addEventListener('click', () => signOut(auth));

// --- LOAD USER PROFILE ---
async function loadProfile() {
    if (!currentUser) return;
    const docSnap = await getDoc(doc(db, "users", currentUser.uid));
    if (docSnap.exists()) {
        const data = docSnap.data();
        document.getElementById('profile-username').innerText = `@${data.username}`;
        document.getElementById('profile-coins').innerText = data.coins;
        
        // Dynamic rank determination
        let rank = "Kitty Rookie";
        if (data.coins > 500) rank = "Meme Enthusiast";
        if (data.coins > 2000) rank = "Meme Lord";
        document.getElementById('profile-rank').innerText = `Rank: ${rank}`;
    }
}

// --- CREATE & POST SYSTEM ---
document.getElementById('submit-post-btn').addEventListener('click', async () => {
    const caption = document.getElementById('post-caption').value;
    const fileInput = document.getElementById('post-file');
    
    if(!caption) return alert("Write a caption before posting!");

    // *Note: Storing files directly as Data URLs for this base phase to keep code localized.
    let inlineImageUrl = "https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=500"; 
    
    if (fileInput.files.length > 0) {
        const file = fileInput.files[0];
        inlineImageUrl = await convertBase64(file);
    }

    try {
        const userSnap = await getDoc(doc(db, "users", currentUser.uid));
        const username = userSnap.exists() ? userSnap.data().username : "AnonymousCat";

        await addDoc(collection(db, "posts"), {
            type: "meme",
            mediaURL: inlineImageUrl,
            caption: caption,
            creatorId: currentUser.uid,
            creatorName: username,
            likes: 0,
            dislikes: 0,
            hype: 0,
            createdAt: new Date()
        });

        // Clear forms and reset
        document.getElementById('post-caption').value = "";
        fileInput.value = "";
        showView('home-feed');
    } catch(err) {
        alert("Error saving your post: " + err.message);
    }
});

// --- RENDER TIMELINE FEED WITH VOTING LOGIC ---
async function loadFeed() {
    const feedContainer = document.getElementById('posts-feed-container');
    feedContainer.innerHTML = `<p class="loading">Fetching fresh memes...</p>`;

    const q = query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(25));
    const querySnapshot = await getDocs(q);
    
    feedContainer.innerHTML = "";
    if(querySnapshot.empty) {
        feedContainer.innerHTML = `<p class="loading">No posts yet. Be the first to post a cat meme!</p>`;
        return;
    }

    querySnapshot.forEach((postDoc) => {
        const post = postDoc.data();
        const card = document.createElement('div');
        card.className = "post-card";
        card.innerHTML = `
            <div class="post-header">
                <span class="post-user">🐱 @${post.creatorName || 'anonymous'}</span>
            </div>
            <img class="post-img" src="${post.mediaURL}" alt="Meme content">
            <p class="post-caption">${post.caption}</p>
            <div class="post-actions">
                <button class="action-btn" onclick="vote('${postDoc.id}', '${post.creatorId}', 'likes')">👍 <span>${post.likes || 0}</span></button>
                <button class="action-btn" onclick="vote('${postDoc.id}', '${post.creatorId}', 'dislikes')">👎 <span>${post.dislikes || 0}</span></button>
                <button class="action-btn hype-btn" onclick="vote('${postDoc.id}', '${post.creatorId}', 'hype')">🔥 <span>${post.hype || 0}</span></button>
            </div>
        `;
        feedContainer.appendChild(card);
    });
}

// --- COIN TRANSACTION VOTE ENGINE ---
window.vote = async function(postId, creatorId, voteType) {
    let coinReward = 0;
    if(voteType === 'likes') coinReward = 5;
    if(voteType === 'hype') coinReward = 10;

    try {
        // Increment post interactions counter
        const postRef = doc(db, "posts", postId);
        await updateDoc(postRef, { [voteType]: increment(1) });

        // Step 5 Economy Rule: Update post creator's wallet balance
        if(coinReward > 0) {
            const userWalletRef = doc(db, "users", creatorId);
            await updateDoc(userWalletRef, { coins: increment(coinReward) });
        }

        // Live refresh local layout update
        loadFeed();
    } catch(err) {
        console.error("Action error:", err);
    }
};

// --- LEADERBOARD COMPONENT ---
async function loadLeaderboard() {
    const listEl = document.getElementById('leaderboard-list');
    listEl.innerHTML = "<li>Calculating ranking metrics...</li>";
    
    const q = query(collection(db, "users"), orderBy("coins", "desc"), limit(5));
    const snapshot = await getDocs(q);
    
    listEl.innerHTML = "";
    snapshot.forEach((uDoc) => {
        const user = uDoc.data();
        const li = document.createElement('li');
        li.innerHTML = `${user.username} — <strong>${user.coins} 🪙</strong>`;
        listEl.appendChild(li);
    });
}

// Base64 helper for processing local storage attachments
function convertBase64(file) {
    return new Promise((resolve, reject) => {
        const fileReader = new FileReader();
        fileReader.readAsDataURL(file);
        fileReader.onload = () => resolve(fileReader.result);
        fileReader.onerror = (error) => reject(error);
    });
}