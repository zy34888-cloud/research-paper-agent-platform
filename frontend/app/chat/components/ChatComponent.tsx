import React, { useEffect, useRef, useState } from "react";
import { Button, message } from "antd";
import { v4 as uuidv4 } from "uuid";
import MessageInput from "../components/MessageInput";
import { useLayoutContext } from "../../layout-context";
import { ChatComponentProps, Message } from "../types/chat.types";
import { useStreamChat } from "../hooks/useStreamChat";
import MessageBubble from "../components/MessageBubble";
import useChatActions from "../hooks/useChatActions";

const ChatComponent: React.FC<ChatComponentProps> = ({ threadId }) => {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [paperInfo, setPaperInfo] = useState<{
    paperId: string;
    filename: string;
    textLength: number;
    chunkCount: number;
    indexError?: string | null;
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { agentId, currentThreadId, setCurrentThreadId } = useLayoutContext();

  useEffect(() => {
    if (threadId) {
      setCurrentThreadId(threadId);
    }
  }, [threadId, setCurrentThreadId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (messages.length > 0) {
      localStorage.setItem(
        "chatMessages-" + currentThreadId,
        JSON.stringify(messages),
      );
    }
  }, [messages, currentThreadId]);

  const { handleNewChat } = useChatActions({
    setMessages,
    setInput,
    isStreaming,
    setIsStreaming,
  });

  useEffect(() => {
    if (!currentThreadId || currentThreadId === "") {
      handleNewChat();
      return;
    }

    const storedMessages = localStorage.getItem(
      "chatMessages-" + currentThreadId,
    );
    setMessages(storedMessages ? JSON.parse(storedMessages) : []);
  }, [currentThreadId]);

  const { handleStream } = useStreamChat({
    currentThreadId,
    agentId,
    paperId: paperInfo?.paperId,
    setMessages,
    isStreaming,
    setIsStreaming,
  });

  const handleSend = async () => {
    const messageToSend = input;
    setInput("");
    setIsStreaming(true);

    if (!currentThreadId) {
      const nextThreadId = uuidv4();
      setCurrentThreadId(nextThreadId);
      window.dispatchEvent(
        new CustomEvent("add-session", {
          detail: { threadId: nextThreadId, msg: messageToSend },
        }),
      );
    }

    await handleStream(messageToSend);
  };
const handleQuickPrompt = async (prompt: string) => {
  if (!paperInfo?.paperId) {
    message.warning("请先上传论文 PDF");
    return;
  }

  if (isStreaming) {
    return;
  }

  setInput("");
  setIsStreaming(true);

  if (!currentThreadId) {
    const nextThreadId = uuidv4();
    setCurrentThreadId(nextThreadId);
    window.dispatchEvent(
      new CustomEvent("add-session", {
        detail: { threadId: nextThreadId, msg: prompt },
      }),
    );
  }

  await handleStream(prompt);
};

  const handleUploadPaper = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      message.error("请上传 PDF 文件");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    setIsUploading(true);
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_BASE_URL}/papers/upload`,
        {
          method: "POST",
          body: formData,
        },
      );

      if (!response.ok) {
        throw new Error(await response.text());
      }

      const result = await response.json();
      setPaperInfo({
        paperId: result.paper_id,
        filename: result.filename,
        textLength: result.text_length,
        chunkCount: result.chunk_count,
        indexError: result.index_error,
      });
      message.success("论文上传成功");
    } catch (error) {
      console.error(error);
      message.error("论文上传失败，请检查后端日志");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

const quickPrompts = [
  {
    label: "总结论文",
    prompt: "请总结这篇论文的研究背景、核心问题、主要方法、实验结果和主要贡献。",
  },
  {
    label: "方法分析",
    prompt: "请分析这篇论文的方法部分，包括模型结构、关键机制、算法流程和创新点。",
  },
  {
    label: "实验分析",
    prompt: "请分析这篇论文的实验设置，包括数据集、评价指标、对比方法、实验结果和结论。",
  },
  {
    label: "复现建议",
    prompt: "如果我要复现这篇论文，请给出环境配置、数据准备、模型实现、训练流程、评估方法和可能风险。",
  },
];

  return (
    <div className="h-full">
      <div className="px-12 pt-4">
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) {
              handleUploadPaper(file);
            }
          }}
        />
        <div className="flex items-center gap-3">
          <Button
            type="primary"
            loading={isUploading}
            onClick={() => fileInputRef.current?.click()}
          >
            上传论文 PDF
          </Button>
          {paperInfo && (
            <div className="text-sm text-gray-600">
              已上传：{paperInfo.filename}，文本长度 {paperInfo.textLength}，
              分块 {paperInfo.chunkCount}
              {paperInfo.indexError ? "，RAG 索引未完成" : ""}
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {quickPrompts.map((item) => (
          <Button
            key={item.label}
            onClick={() => handleQuickPrompt(item.prompt)}
            disabled={!paperInfo?.paperId || isStreaming}
          >
            {item.label}
          </Button>
        ))}
      </div>

      <div className="chat-messages overflow-y-auto p-4 h-[calc(100vh-340px)]">
        {messages.length === 0 && (
          <div className="flex flex-col justify-center items-center min-h-full text-gray-600 space-y-2">
            <div className="text-2xl font-medium">
              欢迎使用科研论文智能 Agent 平台
            </div>
            <div className="text-base">
              上传或选择论文后，可以开始提问、总结和分析论文内容。
            </div>
          </div>
        )}
        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} isStreaming={isStreaming} />
        ))}
        <div ref={messagesEndRef} />
      </div>

      <MessageInput
        input={input}
        setInput={setInput}
        handleSend={handleSend}
        isStreaming={isStreaming}
      />
    </div>
  );
};

export default ChatComponent;
