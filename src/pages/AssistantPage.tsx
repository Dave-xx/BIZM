import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Sparkles,
  Send,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { adjustProductStock, saveExpense } from '../lib/firestoreService';
import { todayIsoDate } from '../lib/formatters';
import { AiConversation, AiMessage, ProposedAiAction } from '../types/bizpilot';
import { EmptyState, useToast } from '../components/ui/Primitives';

const STARTER_PROMPTS = [
  'What is my net profit and gross margin for the last 30 days?',
  'Which products are out of stock or running low?',
  'Break down our top operating expenses this month.',
  'Who are our top customers and how much is owed in receivables?',
  'Draft an operating expense of 2,500 for Delivery Rider today.',
];

export function AssistantPage() {
  const {
    firebaseUser,
    activeBusiness,
    currentRole,
    permissions,
    products,
    sales,
    expenses,
    customers,
    getAuthToken,
  } = useAuth();
  const { notify } = useToast();

  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  // Keep full proposed action payloads in session memory (Firestore rules store actionStatus cleanly)
  const [proposedActionsMap, setProposedActionsMap] = useState<Record<string, ProposedAiAction>>({});

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [executingId, setExecutingId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Subscribe to user's conversations in active business
  useEffect(() => {
    if (!firebaseUser || !activeBusiness) {
      setConversations([]);
      setActiveConvId(null);
      return;
    }
    const qConv = query(
      collection(db, 'businesses', activeBusiness.id, 'aiConversations'),
      where('businessId', '==', activeBusiness.id),
      where('userId', '==', firebaseUser.uid)
    );
    const unsub = onSnapshot(
      qConv,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as AiConversation))
          .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
        setConversations(list);
        setActiveConvId((prev) => {
          if (prev && list.some((c) => c.id === prev)) return prev;
          return list[0]?.id || null;
        });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${activeBusiness.id}/aiConversations`)
    );
    return unsub;
  }, [firebaseUser, activeBusiness]);

  // Subscribe to messages for selected conversation
  useEffect(() => {
    if (!firebaseUser || !activeBusiness || !activeConvId) {
      setMessages([]);
      return;
    }
    const qMsg = query(
      collection(db, 'businesses', activeBusiness.id, 'aiConversations', activeConvId, 'messages'),
      where('businessId', '==', activeBusiness.id),
      where('userId', '==', firebaseUser.uid)
    );
    const unsub = onSnapshot(
      qMsg,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as AiMessage))
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? Date.now() / 1000;
            const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? Date.now() / 1000;
            return ta - tb;
          });
        setMessages(list);
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `businesses/${activeBusiness.id}/aiConversations/${activeConvId}/messages`
        )
    );
    return unsub;
  }, [firebaseUser, activeBusiness, activeConvId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const businessSnapshot = useMemo(() => {
    if (!activeBusiness) return null;
    return {
      businessName: activeBusiness.name,
      currency: activeBusiness.currency,
      timezone: activeBusiness.timezone,
      userRole: currentRole,
      products: products.map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        category: p.category,
        purchasePrice: p.purchasePrice,
        sellingPrice: p.sellingPrice,
        quantity: p.quantity,
        minStockLevel: p.minStockLevel,
        expiryDate: p.expiryDate,
        status: p.status,
      })),
      sales: sales.map((s) => ({
        id: s.id,
        receiptNumber: s.receiptNumber,
        customerName: s.customerName,
        items: s.items,
        totalAmount: s.totalAmount,
        cogsTotal: s.cogsTotal,
        amountPaid: s.amountPaid,
        balanceDue: s.balanceDue,
        paymentMethod: s.paymentMethod,
        status: s.status,
        saleDate: s.saleDate,
      })),
      expenses: expenses.map((e) => ({
        id: e.id,
        title: e.title,
        category: e.category,
        amount: e.amount,
        isInventoryPurchase: e.isInventoryPurchase,
        paymentMethod: e.paymentMethod,
        expenseDate: e.expenseDate,
        status: e.status,
      })),
      customers: customers.map((c) => ({
        id: c.id,
        fullName: c.fullName,
        customerType: c.customerType,
        totalSpent: c.totalSpent,
        transactionCount: c.transactionCount,
        outstandingBalance: c.outstandingBalance,
        lastPurchaseAt: c.lastPurchaseAt,
      })),
    };
  }, [activeBusiness, currentRole, products, sales, expenses, customers]);

  const handleNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
  };

  const handleDeleteConversation = async (convId: string) => {
    if (!activeBusiness) return;
    try {
      await deleteDoc(doc(db, 'businesses', activeBusiness.id, 'aiConversations', convId));
      if (activeConvId === convId) setActiveConvId(null);
      notify('info', 'Conversation deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `businesses/${activeBusiness.id}/aiConversations/${convId}`);
    }
  };

  const sendMessage = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || !firebaseUser || !activeBusiness || !businessSnapshot || sending) return;

    setInput('');
    setSending(true);

    let convId = activeConvId;
    const nowIso = new Date().toISOString();

    try {
      // Ensure conversation exists
      if (!convId) {
        convId = `conv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const convRef = doc(db, 'businesses', activeBusiness.id, 'aiConversations', convId);
        const userMsgId = `msg_${Date.now().toString(36)}_u`;
        const batch = writeBatch(db);
        batch.set(convRef, {
          businessId: activeBusiness.id,
          memberUids: activeBusiness.memberUids,
          userId: firebaseUser.uid,
          title: text.slice(0, 64),
          lastMessageAt: nowIso,
          createdAt: serverTimestamp(),
        });
        batch.set(
          doc(db, 'businesses', activeBusiness.id, 'aiConversations', convId, 'messages', userMsgId),
          {
            businessId: activeBusiness.id,
            memberUids: activeBusiness.memberUids,
            userId: firebaseUser.uid,
            role: 'user',
            content: text,
            actionStatus: 'none',
            createdAt: serverTimestamp(),
          }
        );
        await batch.commit();
        setActiveConvId(convId);
      } else {
        const userMsgId = `msg_${Date.now().toString(36)}_u`;
        const batch = writeBatch(db);
        batch.update(doc(db, 'businesses', activeBusiness.id, 'aiConversations', convId), {
          lastMessageAt: nowIso,
        });
        batch.set(
          doc(db, 'businesses', activeBusiness.id, 'aiConversations', convId, 'messages', userMsgId),
          {
            businessId: activeBusiness.id,
            memberUids: activeBusiness.memberUids,
            userId: firebaseUser.uid,
            role: 'user',
            content: text,
            actionStatus: 'none',
            createdAt: serverTimestamp(),
          }
        );
        await batch.commit();
      }

      const token = await getAuthToken();
      const historyPayload = messages.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: text,
          history: historyPayload,
          snapshot: businessSnapshot,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'BizPilot Intelligence could not process this request.');
      }

      const assistantMsgId = `msg_${Date.now().toString(36)}_a`;
      const toolsUsed: string[] = Array.isArray(data.toolsUsed) ? data.toolsUsed.slice(0, 10) : [];
      const proposed: ProposedAiAction | null = data.proposedAction || null;

      if (proposed) {
        setProposedActionsMap((prev) => ({ ...prev, [assistantMsgId]: proposed }));
      }

      const assistantContent = String(data.reply || 'Analysis complete.').slice(0, 7900);

      const batch = writeBatch(db);
      batch.set(
        doc(db, 'businesses', activeBusiness.id, 'aiConversations', convId, 'messages', assistantMsgId),
        {
          businessId: activeBusiness.id,
          memberUids: activeBusiness.memberUids,
          userId: firebaseUser.uid,
          role: 'assistant',
          content: assistantContent,
          ...(toolsUsed.length > 0 ? { toolsUsed } : {}),
          actionStatus: proposed ? 'pending' : 'none',
          createdAt: serverTimestamp(),
        }
      );
      batch.update(doc(db, 'businesses', activeBusiness.id, 'aiConversations', convId), {
        lastMessageAt: new Date().toISOString(),
      });
      await batch.commit();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to reach BizPilot Intelligence.';
      notify('error', 'Assistant Error', msg);
    } finally {
      setSending(false);
    }
  };

  const handleActionDecision = async (msg: AiMessage, decision: 'confirmed' | 'dismissed') => {
    if (!activeBusiness || !firebaseUser || !activeConvId) return;
    const action = proposedActionsMap[msg.id];
    setExecutingId(msg.id);

    try {
      if (decision === 'confirmed' && action) {
        if (action.actionType === 'draft_expense') {
          if (!permissions.canManageExpenses) {
            throw new Error('Your role does not permit recording expenses.');
          }
          await saveExpense({
            business: activeBusiness,
            data: {
              title: action.payload.title || 'AI Drafted Expense',
              category: action.payload.category || 'Other',
              amount: Number(action.payload.amount || 0),
              isInventoryPurchase: false,
              paymentMethod: 'mpesa',
              expenseDate: todayIsoDate(activeBusiness.timezone),
              notes: `Confirmed via BizPilot Intelligence: ${action.summary}`,
            },
            actorUid: firebaseUser.uid,
            actorName: firebaseUser.displayName || 'User',
          });
          notify('success', 'Expense recorded', action.summary);
        } else if (action.actionType === 'stock_adjustment') {
          if (!permissions.canManageInventory) {
            throw new Error('Your role does not permit inventory adjustments.');
          }
          const target =
            products.find((p) => p.id === action.payload.productId) ||
            products.find(
              (p) =>
                action.payload.productName &&
                p.name.toLowerCase().includes(action.payload.productName.toLowerCase())
            );
          if (!target) {
            throw new Error('Matching product not found in inventory.');
          }
          const delta = Number(action.payload.quantityDelta || 0);
          await adjustProductStock({
            business: activeBusiness,
            product: target,
            delta,
            type: delta >= 0 ? 'restock' : 'adjustment',
            reason: action.payload.reason || action.summary,
            actorUid: firebaseUser.uid,
            actorName: firebaseUser.displayName || 'User',
          });
          notify('success', 'Stock updated', `${target.name} adjusted by ${delta >= 0 ? `+${delta}` : delta}`);
        }
      }

      await updateDoc(
        doc(db, 'businesses', activeBusiness.id, 'aiConversations', activeConvId, 'messages', msg.id),
        { actionStatus: decision }
      );
      if (decision === 'dismissed') {
        notify('info', 'Action dismissed');
      }
    } catch (err: unknown) {
      notify('error', 'Action failed', err instanceof Error ? err.message : 'Unable to execute');
    } finally {
      setExecutingId(null);
    }
  };

  if (!permissions.canUseAI) {
    return (
      <EmptyState
        icon={<Sparkles className="w-5 h-5" />}
        title="BizPilot Intelligence unavailable"
        description="Your account role does not currently have assistant access."
      />
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[calc(100vh-10rem)]">
      {/* Conversations Sidebar */}
      <div className="lg:col-span-3 bg-white border border-[#E7EAF0] rounded-xl flex flex-col overflow-hidden">
        <div className="p-4 border-b border-[#E7EAF0] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#635BFF]" />
            <h2 className="text-sm font-semibold text-[#182230]">Conversations</h2>
          </div>
          <button
            onClick={handleNewChat}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#101828] hover:bg-[#16243A] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {conversations.length === 0 ? (
            <p className="text-xs text-[#667085] p-4 text-center">
              Start a conversation to ask questions about your business ledger.
            </p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs cursor-pointer transition-colors ${
                  activeConvId === conv.id
                    ? 'bg-[#EEF0FF] text-[#182230] font-medium'
                    : 'text-[#667085] hover:bg-[#F6F8FC] hover:text-[#182230]'
                }`}
                onClick={() => setActiveConvId(conv.id)}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  <span className="truncate">{conv.title}</span>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteConversation(conv.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 text-[#98A2B3] hover:text-[#DC5353] rounded cursor-pointer"
                  aria-label="Delete conversation"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Main Chat Pane */}
      <div className="lg:col-span-9 bg-white border border-[#E7EAF0] rounded-xl flex flex-col overflow-hidden h-[calc(100vh-11rem)] min-h-[540px]">
        {/* Chat Header */}
        <div className="px-5 py-3.5 border-b border-[#E7EAF0] flex items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-semibold text-[#182230]">BizPilot Intelligence</h1>
            <p className="text-xs text-[#667085]">
              Tool-verified financial, inventory, and operations analyst · Role: {currentRole.replace('_', ' ')}
            </p>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium text-[#12B8A6]">
            <ShieldCheck className="w-3.5 h-3.5" />
            RBAC &amp; Ledger Verified
          </span>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F6F8FC]/50">
          {messages.length === 0 ? (
            <div className="max-w-xl mx-auto py-8 text-center space-y-5">
              <div className="w-11 h-11 rounded-xl bg-[#EEF0FF] text-[#635BFF] flex items-center justify-center mx-auto">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#182230]">
                  Ask anything about {activeBusiness?.name || 'your business'}
                </h2>
                <p className="text-xs text-[#667085] mt-1 leading-relaxed">
                  Every metric is calculated directly from your verified sales, expense, inventory, and customer records. Actions require your explicit confirmation.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => sendMessage(prompt)}
                    className="p-3 rounded-xl bg-white border border-[#E7EAF0] hover:border-[#635BFF] text-xs text-[#182230] transition-colors text-left cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => {
              const isUser = m.role === 'user';
              const proposed = proposedActionsMap[m.id];
              return (
                <div key={m.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                      isUser
                        ? 'bg-[#101828] text-white'
                        : 'bg-white border border-[#E7EAF0] text-[#182230]'
                    }`}
                  >
                    {!isUser && m.toolsUsed && m.toolsUsed.length > 0 && (
                      <p className="text-[11px] text-[#635BFF] font-medium mb-1.5">
                        Verified via {m.toolsUsed.map((t) => t.replace(/_/g, ' ')).join(' · ')}
                      </p>
                    )}

                    <div className="whitespace-pre-wrap">{m.content}</div>

                    {/* Proposed Write Action Confirmation Card */}
                    {!isUser && m.actionStatus === 'pending' && proposed && (
                      <div className="mt-3 p-3.5 rounded-xl bg-[#F6F8FC] border border-[#635BFF]/30 space-y-2.5">
                        <div>
                          <p className="text-[11px] font-semibold text-[#635BFF]">Action Confirmation Required</p>
                          <p className="text-xs font-medium text-[#182230] mt-0.5">{proposed.summary}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleActionDecision(m, 'confirmed')}
                            disabled={executingId === m.id}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#16A36A] hover:bg-[#138A58] rounded-lg disabled:opacity-60 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{executingId === m.id ? 'Applying...' : 'Confirm & Execute'}</span>
                          </button>
                          <button
                            onClick={() => handleActionDecision(m, 'dismissed')}
                            disabled={executingId === m.id}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#667085] bg-white border border-[#E7EAF0] hover:text-[#182230] rounded-lg cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Dismiss</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {!isUser && m.actionStatus === 'confirmed' && (
                      <p className="mt-2 text-[11px] font-medium text-[#16A36A]">
                        Confirmed and applied to ledger
                      </p>
                    )}
                    {!isUser && m.actionStatus === 'dismissed' && (
                      <p className="mt-2 text-[11px] text-[#667085]">Proposed action dismissed</p>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="bg-white border border-[#E7EAF0] rounded-2xl px-4 py-3 text-xs text-[#667085] flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#635BFF] animate-spin" />
                <span>Analyzing business ledger...</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-3.5 bg-white border-t border-[#E7EAF0] flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about profit margins, low stock, expenses, or customer balances..."
            className="flex-1 px-3.5 py-2.5 text-xs bg-[#F6F8FC] border border-[#E7EAF0] rounded-lg focus:outline-none focus:bg-white focus:border-[#635BFF]"
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#635BFF] hover:bg-[#5249F5] rounded-lg disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Ask Pilot</span>
          </button>
        </form>
      </div>
    </div>
  );
}
