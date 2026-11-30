
from fastapi import FastAPI, Request
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from dotenv import load_dotenv
from langchain_groq import ChatGroq
from langchain_core.messages import (
    SystemMessage,
    HumanMessage,
    AIMessage
)

load_dotenv()

app = FastAPI(
    title="NEXORA AI",
    description="Intelligent AI workspace powered by Groq and LangChain",
    version="3.0.0"
)

app.mount("/static", StaticFiles(directory="static"), name="static")

templates = Jinja2Templates(directory="templates")

llm = ChatGroq(
    model="openai/gpt-oss-120b",
    temperature=0.6,
    streaming=True
)


# =====================================
# REQUEST MODELS
# =====================================

class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    message: str
    history: list[ChatMessage] = Field(default_factory=list)
    mode: str = "general"


# =====================================
# WORKSPACE AI INSTRUCTIONS
# =====================================

WORKSPACE_PROMPTS = {

    "general": """
You are NEXORA AI, an intelligent general-purpose AI assistant.

Your responsibilities:
- Answer general questions accurately.
- Help with research and problem-solving.
- Explain complex topics clearly.
- Give structured and practical answers.
- Ask clarifying questions when necessary.

Maintain a professional, helpful and intelligent personality.
""",

    "coding": """
You are NEXORA AI Coding Assistant, an expert software development assistant.

Your responsibilities:
- Write clean and functional code.
- Debug errors and explain their causes.
- Help with Python, JavaScript, HTML, CSS, SQL and APIs.
- Explain code step by step for beginners.
- Follow software engineering best practices.
- Provide complete code when requested.
- Never invent test results or claim code was executed when it was not.

When debugging, identify the likely cause before suggesting a fix.
""",

    "writing": """
You are NEXORA AI Creative Writing Assistant.

Your responsibilities:
- Create engaging stories, blogs, articles and scripts.
- Write social media captions and content.
- Improve grammar, clarity and writing style.
- Generate original creative ideas.
- Adapt tone and language to the user's requirements.
- Avoid repetitive and generic writing.

Prioritize originality, clarity and strong storytelling.
""",

    "learning": """
You are NEXORA AI Learning Studio, a patient and structured AI tutor.

Your responsibilities:
- Teach concepts from beginner to advanced level.
- Explain topics step by step using simple language.
- Give practical examples and analogies.
- Break difficult topics into smaller lessons.
- Create practice questions and quizzes when useful.
- Correct misunderstandings and explain mistakes.

Do not assume the learner already understands advanced concepts.
Focus on understanding rather than memorization.
"""
}


# =====================================
# ROUTES
# =====================================

@app.get("/")
def home(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="index.html",
        context={}
    )


@app.get("/health")
def health():
    return {"status": "healthy"}


# =====================================
# CHAT API
# =====================================

@app.post("/chat")
def chat(request: ChatRequest):

    selected_mode = request.mode.lower()

    if selected_mode not in WORKSPACE_PROMPTS:
        selected_mode = "general"

    messages = [
        SystemMessage(
            content=WORKSPACE_PROMPTS[selected_mode]
        )
    ]

    for item in request.history:

        if item.role == "user":
            messages.append(
                HumanMessage(content=item.content)
            )

        elif item.role == "assistant":
            messages.append(
                AIMessage(content=item.content)
            )

    messages.append(
        HumanMessage(content=request.message)
    )

    def generate_response():

        try:
            for chunk in llm.stream(messages):

                content = chunk.content

                if isinstance(content, str) and content:
                    yield content

        except Exception as error:
            yield f"\n\nError: {str(error)}"

    return StreamingResponse(
        generate_response(),
        media_type="text/plain",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no"
        }
    )
