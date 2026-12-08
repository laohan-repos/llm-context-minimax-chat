"use client";

import { Brain, PanelLeftClose, Plus, Trash2 } from "lucide-react";
import { groupConversations } from "@/lib/storage";
import type { Conversation } from "@/lib/models";

interface SidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onShowMemory: (id: string) => void;
  onClose: () => void;
}

export function Sidebar({
  conversations,
  activeId,
  onSelect,
  onNew,
  onDelete,
  onShowMemory,
  onClose,
}: SidebarProps) {
  const groups = groupConversations(conversations);

  return (
    <div className="flex h-full w-[268px] shrink-0 flex-col border-r border-line bg-sidebar">
      <div className="flex items-center gap-1 px-3 pb-1 pt-3">
        <button
          type="button"
          onClick={onNew}
          className="flex h-9 flex-1 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-[13px] font-medium text-ink transition hover:border-line-strong hover:bg-hover"
        >
          <Plus size={15} className="text-accent" />
          新对话
        </button>
        <button
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-faint transition hover:bg-hover hover:text-ink"
          aria-label="收起侧栏"
        >
          <PanelLeftClose size={16} />
        </button>
      </div>

      <div className="mt-1 flex-1 overflow-y-auto px-2 pb-2">
        {groups.length === 0 ? (
          <p className="px-3 pt-6 text-[12.5px] leading-5 text-faint">
            还没有会话，发一条消息就会自动出现在这里。
          </p>
        ) : (
          groups.map((group) => (
            <div key={group.label} className="mb-1">
              <p className="px-3 pb-1 pt-2.5 text-[11px] font-medium text-faint">
                {group.label}
              </p>
              <ul>
                {group.items.map((item) => {
                  const active = item.id === activeId;
                  return (
                    <li key={item.id}>
                      <div
                        className={`group flex items-center gap-1 rounded-lg transition ${
                          active ? "bg-hover" : "hover:bg-hover/70"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelect(item.id)}
                          className={`min-w-0 flex-1 truncate px-3 py-2 text-left text-[13px] transition ${
                            active ? "text-ink" : "text-muted group-hover:text-ink"
                          }`}
                          title={item.title}
                        >
                          {item.title || "新对话"}
                        </button>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            onShowMemory(item.id);
                          }}
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-faint transition hover:bg-surface2 hover:text-accent ${
                            active
                              ? "opacity-100"
                              : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                          }`}
                          aria-label="查看会话记忆"
                          title="查看记忆（系统提示词 / 用户输入 / 模型输出）"
                        >
                          <Brain size={13.5} />
                        </button>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            onDelete(item.id);
                          }}
                          className="mr-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-faint opacity-0 transition hover:bg-surface2 hover:text-red-500 group-hover:opacity-100 focus-visible:opacity-100"
                          aria-label={`删除会话：${item.title || "新对话"}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </div>

      <p className="border-t border-line px-3.5 py-2.5 text-[11px] leading-4 text-faint">
        记忆仅本地保存 · 发送时带上系统提示词与最近 30 条消息
      </p>
    </div>
  );
}
