
const form = document.getElementById("chat-form");
const input = document.getElementById("user-input");
const chatBox = document.getElementById("chat-box");
const sendBtn = document.getElementById("send-btn");

let history = [];

function addMessage(content, role) {
    const message = document.createElement("div");

    message.classList.add("message", role);
    message.textContent = content;

    chatBox.appendChild(message);
    chatBox.scrollTop = chatBox.scrollHeight;
}

form.addEventListener("submit", async (event) => {

    event.preventDefault();

    const userMessage = input.value.trim();

    if (!userMessage) return;

    addMessage(userMessage, "user");

    input.value = "";
    sendBtn.disabled = true;

    const loading = document.createElement("div");
    loading.className = "message assistant";
    loading.textContent = "Thinking...";

    chatBox.appendChild(loading);

    try {

        const response = await fetch("/chat", {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                message: userMessage,
                history: history
            })
        });

        if (!response.ok) {
            throw new Error("Server error: " + response.status);
        }

        const data = await response.json();

        loading.textContent = data.reply;

        history.push({
            role: "user",
            content: userMessage
        });

        history.push({
            role: "assistant",
            content: data.reply
        });

    } catch (error) {

        loading.textContent = "Error: " + error.message;

    } finally {

        sendBtn.disabled = false;
        input.focus();
        chatBox.scrollTop = chatBox.scrollHeight;

    }

});
