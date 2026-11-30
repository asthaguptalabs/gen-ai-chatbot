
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
    title="AI Assistant API",
    description="Conversational AI chatbot powered by Groq and LangChain",
    version="1.0.0"
)

app.mount("/static", StaticFiles(directory="static"), name="static")

templates = Jinja2Templates(directory="templates")

llm = ChatGroq(
    model="openai/gpt-oss-120b",
    temperature=0.6,
    streaming=True
)


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    message: str
    history: list[ChatMessage] = Field(default_factory=list)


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


@app.post("/chat")
def chat(request: ChatRequest):

    messages = [
        SystemMessage(
            content=(
                "You are AI Assistant, a helpful, intelligent and "
                "professional AI assistant. Give clear, accurate "
                "and well-structured answers."
            )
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

