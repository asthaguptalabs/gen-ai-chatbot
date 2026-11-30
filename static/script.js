
/* =====================================
   AI ASSISTANT - CHAT APPLICATION
===================================== */

const form = document.getElementById("chat-form");
const input = document.getElementById("user-input");
const chatBox = document.getElementById("chat-box");
const sendBtn = document.getElementById("send-btn");

const welcomeScreen = document.getElementById("welcome-screen");
const newChatBtn = document.getElementById("new-chat-btn");
const historyContainer = document.getElementById("chat-history");
const themeToggle = document.getElementById("theme-toggle");

const sidebar = document.getElementById("sidebar");
const menuBtn = document.getElementById("menu-btn");
const closeSidebarBtn = document.getElementById("close-sidebar");

const STORAGE_KEY = "ai_assistant_conversations";
const THEME_KEY = "ai_assistant_theme";

let conversations = loadConversations();
let currentChatId = null;
let isGenerating = false;


/* =====================================
   STORAGE
===================================== */

function loadConversations() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch {
        return [];
    }
}

function saveConversations() {
    localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(conversations)
    );
}


/* =====================================
   MARKDOWN RENDERING
===================================== */

function escapeHTML(text) {
    return text.replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function renderMarkdown(text) {
    const codeBlocks = [];

    let safeText = escapeHTML(text);

    safeText = safeText.replace(
        /```([\w-]*)\n?([\s\S]*?)```/g,
        (match, language, code) => {
            const placeholder = `CODEBLOCK${codeBlocks.length}END`;

            codeBlocks.push(
                `<pre><code>${code}</code></pre>`
            );

            return placeholder;
        }
    );

    safeText = safeText.replace(
        /^### (.*)$/gm, "<h3>$1</h3>"
    );

    safeText = safeText.replace(
        /^## (.*)$/gm, "<h2>$1</h2>"
    );

    safeText = safeText.replace(
        /^# (.*)$/gm, "<h1>$1</h1>"
    );

    safeText = safeText.replace(
        /\*\*(.*?)\*\*/g, "<strong>$1</strong>"
    );

    safeText = safeText.replace(
        /\*(.*?)\*/g, "<em>$1</em>"
    );

    safeText = safeText.replace(
        /`([^`]+)`/g, "<code>$1</code>"
    );

    const lines = safeText.split("\n");
    const output = [];

    let inList = false;
    let listType = "";

    function closeList() {
        if (inList) {
            output.push(`</${listType}>`);
            inList = false;
            listType = "";
        }
    }

    for (const line of lines) {
        const unordered = line.match(/^\s*[-*]\s+(.*)/);
        const ordered = line.match(/^\s*\d+\.\s+(.*)/);

        if (unordered || ordered) {
            const type = unordered ? "ul" : "ol";

            if (inList && listType !== type) {
                closeList();
            }

            if (!inList) {
                output.push(`<${type}>`);
                inList = true;
                listType = type;
            }

            output.push(
                `<li>${(unordered || ordered)[1]}</li>`
            );

        } else {
            closeList();

            if (/^CODEBLOCK\d+END$/.test(line)) {
                output.push(line);
            } else if (/^<h[1-3]>/.test(line)) {
                output.push(line);
            } else if (line.trim()) {
                output.push(`<p>${line}</p>`);
            }
        }
    }

    closeList();

    let html = output.join("");

    codeBlocks.forEach((block, index) => {
        html = html.replace(`CODEBLOCK${index}END`, block);
    });

    return html;
}


/* =====================================
   CHAT UI
===================================== */

function addMessage(content, role) {
    const message = document.createElement("div");
    message.className = `message ${role}`;

    const messageContent = document.createElement("div");
    messageContent.className = "message-content";

    if (role === "assistant") {
        messageContent.innerHTML = renderMarkdown(content);

        const copyBtn = document.createElement("button");
        copyBtn.className = "copy-btn";
        copyBtn.textContent = "Copy response";

        copyBtn.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(content);
                copyBtn.textContent = "Copied!";
                setTimeout(() => {
                    copyBtn.textContent = "Copy response";
                }, 1500);
            } catch {
                copyBtn.textContent = "Copy unavailable";
            }
        });

        message.appendChild(messageContent);
        message.appendChild(copyBtn);

    } else {
        messageContent.textContent = content;
        message.appendChild(messageContent);
    }

    chatBox.appendChild(message);
    chatBox.scrollTop = chatBox.scrollHeight;

    return messageContent;
}


function refreshChat() {
    chatBox.innerHTML = "";

    const conversation = conversations.find(
        chat => chat.id === currentChatId
    );

    if (!conversation || conversation.messages.length === 0) {
        welcomeScreen.style.display = "block";
        return;
    }

    welcomeScreen.style.display = "none";

    conversation.messages.forEach(message => {
        addMessage(message.content, message.role);
    });
}


/* =====================================
   CHAT HISTORY
===================================== */

function renderHistory() {
    historyContainer.innerHTML = "";

    if (conversations.length === 0) {
        historyContainer.innerHTML =
            '<p class="empty-history">Your conversations will appear here.</p>';
        return;
    }

    [...conversations].reverse().forEach(chat => {
        const button = document.createElement("button");

        button.className = "history-item";

        if (chat.id === currentChatId) {
            button.classList.add("active");
        }

        button.textContent = chat.title || "New conversation";

        button.addEventListener("click", () => {
            if (isGenerating) return;

            currentChatId = chat.id;
            refreshChat();
            renderHistory();

            sidebar.classList.remove("open");
        });

        historyContainer.appendChild(button);
    });
}


function createNewChat() {
    if (isGenerating) return;

    currentChatId = null;
    chatBox.innerHTML = "";
    welcomeScreen.style.display = "block";

    renderHistory();
}


/* =====================================
   SEND MESSAGE - STREAMING
===================================== */

async function sendMessage(message) {
    if (!message || isGenerating) return;

    if (!currentChatId) {
        const newChat = {
            id: Date.now().toString(),
            title: message.slice(0, 35),
            messages: []
        };

        conversations.push(newChat);
        currentChatId = newChat.id;
    }

    const conversation = conversations.find(
        chat => chat.id === currentChatId
    );

    const previousHistory = conversation.messages.map(item => ({
        role: item.role,
        content: item.content
    }));

    conversation.messages.push({
        role: "user",
        content: message
    });

    saveConversations();

    welcomeScreen.style.display = "none";
    addMessage(message, "user");

    input.value = "";
    input.style.height = "auto";

    isGenerating = true;
    sendBtn.disabled = true;
    sendBtn.textContent = "…";

    const assistantContent = addMessage("", "assistant");

    let fullResponse = "";

    try {
        const response = await fetch("/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                message: message,
                history: previousHistory
            })
        });

        if (!response.ok) {
            throw new Error(`Server error: ${response.status}`);
        }

        if (!response.body) {
            throw new Error("Streaming is not supported by this browser.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();

        while (true) {
            const { value, done } = await reader.read();

            if (done) break;

            fullResponse += decoder.decode(value, {
                stream: true
            });

            assistantContent.innerHTML =
                renderMarkdown(fullResponse);

            chatBox.scrollTop = chatBox.scrollHeight;
        }

        fullResponse += decoder.decode();

        assistantContent.innerHTML =
            renderMarkdown(fullResponse);

        conversation.messages.push({
            role: "assistant",
            content: fullResponse
        });

        saveConversations();

    } catch (error) {
        fullResponse = `Error: ${error.message}`;

        assistantContent.textContent = fullResponse;

        conversation.messages.push({
            role: "assistant",
            content: fullResponse
        });

        saveConversations();

    } finally {
        isGenerating = false;
        sendBtn.disabled = false;
        sendBtn.textContent = "↑";

        // Add copy button to the completed response
        const assistantMessage = assistantContent.parentElement;

        if (assistantMessage && !assistantMessage.querySelector(".copy-btn")) {
            const copyBtn = document.createElement("button");
            copyBtn.className = "copy-btn";
            copyBtn.textContent = "Copy response";

            copyBtn.addEventListener("click", async () => {
                try {
                    await navigator.clipboard.writeText(fullResponse);
                    copyBtn.textContent = "Copied!";
                    setTimeout(() => {
                        copyBtn.textContent = "Copy response";
                    }, 1500);
                } catch {
                    copyBtn.textContent = "Copy unavailable";
                }
            });

            assistantMessage.appendChild(copyBtn);
        }

        renderHistory();
        input.focus();
        chatBox.scrollTop = chatBox.scrollHeight;
    }
}


/* =====================================
   FORM EVENTS
===================================== */

form.addEventListener("submit", event => {
    event.preventDefault();

    const message = input.value.trim();

    if (message) {
        sendMessage(message);
    }
});


input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = `${input.scrollHeight}px`;
});


input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        form.requestSubmit();
    }
});


/* =====================================
   NEW CHAT
===================================== */

newChatBtn.addEventListener("click", createNewChat);


/* =====================================
   PROMPT CARDS
===================================== */

document.querySelectorAll(".prompt-card").forEach(card => {
    card.addEventListener("click", () => {
        const prompt = card.dataset.prompt;

        input.value = prompt;
        sendMessage(prompt);
    });
});


/* =====================================
   THEME TOGGLE
===================================== */

function applyTheme(theme) {
    document.body.classList.toggle(
        "light",
        theme === "light"
    );

    themeToggle.textContent =
        theme === "light" ? "☾" : "☀";

    localStorage.setItem(THEME_KEY, theme);
}

const savedTheme = localStorage.getItem(THEME_KEY) || "dark";
applyTheme(savedTheme);

themeToggle.addEventListener("click", () => {
    const newTheme = document.body.classList.contains("light")
        ? "dark"
        : "light";

    applyTheme(newTheme);
});


/* =====================================
   MOBILE SIDEBAR
===================================== */

menuBtn.addEventListener("click", () => {
    sidebar.classList.add("open");
});

closeSidebarBtn.addEventListener("click", () => {
    sidebar.classList.remove("open");
});


/* =====================================
   INITIALIZE
===================================== */

renderHistory();

