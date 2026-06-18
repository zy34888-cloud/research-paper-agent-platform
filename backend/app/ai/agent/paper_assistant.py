from typing import Literal

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, SystemMessage
from langchain_core.runnables import RunnableConfig, RunnableLambda, RunnableSerializable
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode

from ai.llm import get_model, settings
from ai.tools.paper_tools import search_paper


class AgentState(MessagesState):
    """State of the paper assistant."""


tools = [search_paper]


def build_instructions(paper_id: str | None) -> str:
    return f"""
You are a research paper assistant.

Your task is to help users understand, summarize, and analyze academic papers.

The current paper_id is: {paper_id or "not provided"}.

You must follow these rules:
1. Use the search_paper tool when the user asks about paper content.
2. Do not fabricate paper details.
3. If the retrieved paper context is insufficient, say that the current paper does not provide enough information.
4. Give structured answers when possible.
5. For summaries, include background, problem, method, experiments, results, and contributions.
6. For reproduction suggestions, include environment, data, model, training, evaluation, and possible risks.

You can help with:
- Paper summary
- Method analysis
- Experiment analysis
- Innovation points
- Limitations
- Reproduction plan
- Related work explanation
"""


def wrap_model(
    model: BaseChatModel,
    paper_id: str | None,
) -> RunnableSerializable[AgentState, AIMessage]:
    model = model.bind_tools(tools)

    preprocessor = RunnableLambda(
        lambda state: [SystemMessage(content=build_instructions(paper_id))]
        + state["messages"],
        name="PaperStateModifier",
    )

    return preprocessor | model


async def call_model(state: AgentState, config: RunnableConfig) -> AgentState:
    model_name = config["configurable"].get("model", settings.DEFAULT_MODEL)
    paper_id = config["configurable"].get("paper_id")

    model = get_model(model_name)
    model_runnable = wrap_model(model, paper_id)

    response = await model_runnable.ainvoke(state, config)

    return {"messages": [response]}


def pending_tool_calls(state: AgentState) -> Literal["tools", "done"]:
    last_message = state["messages"][-1]

    if not isinstance(last_message, AIMessage):
        raise TypeError(f"Expected AIMessage, got {type(last_message)}")

    if last_message.tool_calls:
        return "tools"

    return "done"


agent = StateGraph(AgentState)
agent.add_node("model", call_model)
agent.add_node("tools", ToolNode(tools=tools))

agent.set_entry_point("model")
agent.add_edge("tools", "model")
agent.add_conditional_edges(
    "model",
    pending_tool_calls,
    {"tools": "tools", "done": END},
)

paper_assistant = agent.compile(
    checkpointer=MemorySaver(),
)

paper_assistant.name = "paper_assistant"