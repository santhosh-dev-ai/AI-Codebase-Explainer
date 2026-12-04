import { promptBuilderService } from './prompt-builder.service';
import { openaiService } from './openai.service';
import { contextManagerService } from './context-manager.service';
import { sessionService } from '../storage/session.service';
import type { ChatMessage, CodeContext, FileReference } from '../../types/ai.types';
import type { SessionData } from '../../types/repository.types';
import type { ArchitectureOverview } from '../../types/analysis.types';
import logger from '../../utils/logger.util';
import config from '../../config/env.config';

export interface ChatResult {
  response: string;
  references: FileReference[];
}

/**
 * Strips robotic introductory formulas, question re-analyses, and meta-commentary
 * from LLM responses, ensuring answers start directly and conversationally.
 */
export function cleanRoboticIntroduction(text: string): string {
  if (!text) return text;

  const roboticPatterns = [
    /^\s*\*{0,2}Direct\s+answer:?\*{0,2}\s*:?\s*/i,
    /^\s*\*{0,2}Answer:?\*{0,2}\s*:?\s*/i,
    /^\s*The user is asking (?:about|for|to) [^.\n]+[.\n]\s*/i,
    /^\s*The key terms? in (?:your|the) question (?:are|is):?[^.\n]*[.\n]\s*/i,
    /^\s*Based on (?:your|the) question[,:]?\s*/i,
    /^\s*You asked:?[^\n]*\n\s*/i,
    /^\s*Regarding your question (?:about|regarding) [^:\n]+[:.]\s*/i,
    /^\s*Here is (?:the|an|a) (?:direct answer|answer|explanation|overview|summary)[^:\n]*[:.]\s*/i,
    /^\s*Here are (?:the )?(?:\d+|five|three|four|ten) points [^:\n]*[:.]\s*/i,
  ];

  let cleaned = text;
  let matched = true;
  while (matched) {
    matched = false;
    for (const pattern of roboticPatterns) {
      if (pattern.test(cleaned)) {
        cleaned = cleaned.replace(pattern, '').trimStart();
        matched = true;
      }
    }
  }

  return cleaned;
}

export class ChatService {
  private chatHistory = new Map<string, ChatMessage[]>();

  constructor() {
    sessionService.onSessionDeleted((sessionId) => {
      this.clearHistory(sessionId);
      logger.info('Chat history cleared on session deletion', { sessionId });
    });
  }

  /**
   * Intelligently scores and retrieves relevant repository files based on
   * user question intent, semantic keywords, manifests, entry points, and directory proximity.
   */
  private retrieveRelevantFiles(
    files: Map<string, string>,
    message: string,
    currentFilePath?: string,
    explicitRelatedFiles: string[] = []
  ): { paths: string[]; references: FileReference[] } {
    const selectedPaths = new Set<string>();
    const references: FileReference[] = [];

    // Prioritize active file in workspace
    if (currentFilePath && files.has(currentFilePath)) {
      selectedPaths.add(currentFilePath);
      references.push({ path: currentFilePath, reason: 'Active file in view' });
    }

    // Prioritize explicitly highlighted files
    for (const rel of explicitRelatedFiles) {
      if (files.has(rel) && selectedPaths.size < 6) {
        selectedPaths.add(rel);
        references.push({ path: rel, reason: 'Highlighted workspace context' });
      }
    }

    const cleanMsg = message.toLowerCase();
    const isOverviewQuery =
      /\b(what is|explain|overview|about|architecture|how it works|what does this|codebase|project|workflow|structure)\b/i.test(
        cleanMsg
      );

    const stopWords = new Set([
      'what', 'is', 'the', 'how', 'does', 'explain', 'why', 'where', 'can', 'you',
      'in', 'to', 'for', 'and', 'or', 'a', 'an', 'this', 'that', 'it', 'of', 'on',
      'with', 'about', 'from', 'at', 'by', 'tell', 'me', 'give', 'show', 'please',
      'detail', 'more', 'second', 'first', 'third', 'point', 'points', 'help'
    ]);

    const words = cleanMsg
      .replace(/[^a-z0-9_.-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stopWords.has(w));

    const scoredFiles: Array<{ path: string; score: number; reason: string }> = [];

    for (const [filePath, content] of files.entries()) {
      if (selectedPaths.has(filePath)) continue;

      let score = 0;
      let reason = '';
      const lowerPath = filePath.toLowerCase();

      // Manifests and READMEs boost for overview questions
      if (isOverviewQuery) {
        if (/readme(\.md|\.txt)?$/i.test(filePath)) {
          score += 15;
          reason = 'Project documentation';
        } else if (/(package\.json|pyproject\.toml|requirements\.txt|cargo\.toml|go\.mod)$/i.test(filePath)) {
          score += 12;
          reason = 'Dependency manifest';
        } else if (/(server\.(ts|js)|app\.(ts|js)|index\.(ts|js)|main\.py|app\.py)$/i.test(filePath)) {
          score += 10;
          reason = 'Application entry point';
        }
      }

      // Keyword matching in file path
      for (const word of words) {
        if (lowerPath.includes(word)) {
          score += 8;
          reason = `Matched keyword "${word}" in file path`;
        }
      }

      // Keyword matching in file content preview
      const preview = content.slice(0, 3000).toLowerCase();
      let contentMatches = 0;
      for (const word of words) {
        if (preview.includes(word)) {
          contentMatches++;
        }
      }
      if (contentMatches > 0) {
        score += Math.min(contentMatches * 2, 8);
        if (!reason) reason = `Contains keyword matches in source code`;
      }

      // Proximity to active workspace file
      if (currentFilePath) {
        const currentDir = currentFilePath.substring(0, currentFilePath.lastIndexOf('/'));
        const fileDir = filePath.substring(0, filePath.lastIndexOf('/'));
        if (currentDir && currentDir === fileDir) {
          score += 2;
        }
        if (content.includes(currentFilePath) || (files.get(currentFilePath) || '').includes(filePath)) {
          score += 4;
        }
      }

      if (score > 0) {
        scoredFiles.push({ path: filePath, score, reason: reason || 'Relevant source file' });
      }
    }

    scoredFiles.sort((a, b) => b.score - a.score);

    // Pick top scored files up to 5 files
    for (const item of scoredFiles) {
      if (selectedPaths.size >= 5) break;
      selectedPaths.add(item.path);
      references.push({ path: item.path, reason: item.reason });
    }

    // Fallback: If no files were scored and no current file, select top entrypoints or manifests
    if (selectedPaths.size === 0) {
      const allKeys = Array.from(files.keys());
      const fallbackFiles = allKeys.filter((f) =>
        /(readme|package\.json|server|app|index|main)/i.test(f)
      );
      const chosen = (fallbackFiles.length > 0 ? fallbackFiles : allKeys).slice(0, 3);
      for (const f of chosen) {
        selectedPaths.add(f);
        references.push({ path: f, reason: 'Representative codebase file' });
      }
    }

    return {
      paths: Array.from(selectedPaths),
      references,
    };
  }

  /**
   * Synthesizes repository overview, metadata, architecture layers, and risks
   * from session intelligence to provide high-level project comprehension.
   */
  private buildRepositoryOverviewContext(session: SessionData): string {
    const meta = session.metadata;
    const overview: ArchitectureOverview | undefined = session.cachedOverview;

    const primaryLanguage = Object.keys(meta.languages || {})[0] || 'Unknown';
    const detectedFramework = overview?.framework;

    const sections: string[] = [];
    sections.push(`Repository Name: ${meta.name}`);
    sections.push(`Primary Language: ${primaryLanguage}`);
    if (detectedFramework) {
      sections.push(`Detected Framework: ${detectedFramework}`);
    }
    const totalLines = meta.metrics?.totalLines;
    if (meta.isSampled) {
      sections.push(
        `Repository Scale: Sampled analysis of ${meta.analyzedFiles || meta.totalFiles} files out of ${
          meta.rawTotalFiles || meta.totalFiles
        } total repository files.`
      );
    } else {
      sections.push(
        `Repository Scale: Complete analysis of ${meta.totalFiles} files (${totalLines ? totalLines + ' total lines' : 'standard repository scale'}).`
      );
    }

    if (overview) {
      if (overview.summary) {
        sections.push(`Architecture Summary: ${overview.summary}`);
      }
      if (overview.pattern) {
        sections.push(`Architectural Pattern: ${overview.pattern}`);
      }
      if (overview.techStack && overview.techStack.length > 0) {
        sections.push(`Tech Stack: ${overview.techStack.join(', ')}`);
      }
      if (overview.detectedEntryPoints && overview.detectedEntryPoints.length > 0) {
        sections.push(`Entry Points: ${overview.detectedEntryPoints.slice(0, 5).join(', ')}`);
      }
      if (overview.keyModules && overview.keyModules.length > 0) {
        const modulesStr = overview.keyModules
          .slice(0, 5)
          .map((m) => `${m.name} (${m.path}): ${m.responsibility}`)
          .join('; ');
        sections.push(`Key Modules: ${modulesStr}`);
      }
      if (overview.risks && overview.risks.length > 0) {
        const topRisks = overview.risks
          .slice(0, 3)
          .map((r) => `[${r.severity.toUpperCase()}] ${r.title} in ${r.filePath || 'codebase'}: ${r.detail}`)
          .join('; ');
        sections.push(`Identified Code Risks/Improvement Areas: ${topRisks}`);
      }
    }

    return sections.join('\n');
  }

  private prepareChatContext(
    sessionId: string,
    message: string,
    context?: CodeContext
  ) {
    const session = sessionService.getSession(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }

    const history = this.chatHistory.get(sessionId) || [];
    const files = session.files;

    // Smart path resolver: exact match, normalized path, or matching entry
    let currentFilePath: string | undefined = undefined;
    if (context?.currentFile) {
      if (files.has(context.currentFile)) {
        currentFilePath = context.currentFile;
      } else {
        const norm = context.currentFile.replace(/^[./\\]+/, '').replace(/\\/g, '/');
        for (const k of files.keys()) {
          const normKey = k.replace(/^[./\\]+/, '').replace(/\\/g, '/');
          if (normKey === norm || normKey.endsWith('/' + norm) || norm.endsWith('/' + normKey)) {
            currentFilePath = k;
            break;
          }
        }
      }
    }

    const explicitRelated = (context?.relatedFiles || []).filter((filePath) => files.has(filePath));

    // Dynamic, question-aware file retrieval
    const { paths: retrievedPaths, references } = this.retrieveRelevantFiles(
      files,
      message,
      currentFilePath,
      explicitRelated
    );

    const primaryLanguage = Object.keys(session.metadata.languages || {})[0] || 'Unknown';
    const detectedFramework = session.cachedOverview?.framework;

    const systemPrompt = promptBuilderService.buildChatSystemPrompt(
      currentFilePath,
      session.metadata.name,
      retrievedPaths,
      {
        name: session.metadata.name,
        language: primaryLanguage,
        framework: detectedFramework,
        totalFiles: session.metadata.totalFiles,
        isSampled: session.metadata.isSampled,
      }
    );

    const repoOverviewContext = this.buildRepositoryOverviewContext(session);
    const codeContext = this.buildCodeContext(
      files,
      retrievedPaths,
      currentFilePath,
      context,
      repoOverviewContext
    );
    const historySummary = contextManagerService.summarizeChatHistory(history);
    const prompt = promptBuilderService.buildChatPrompt(message, codeContext, historySummary);

    return {
      session,
      history,
      systemPrompt,
      prompt,
      references,
    };
  }

  async sendMessage(sessionId: string, message: string, context?: CodeContext): Promise<ChatResult> {
    const { history, systemPrompt, prompt, references } = this.prepareChatContext(
      sessionId,
      message,
      context
    );

    const response = await openaiService.generateCompletion(prompt, systemPrompt, {
      temperature: 0.3,
      maxTokens: 2500,
    });

    const cleanedResponse = cleanRoboticIntroduction(response);

    const userMessage: ChatMessage = {
      id: this.nextMessageId('user'),
      role: 'user',
      content: message,
      timestamp: new Date(),
      context,
      references,
    };

    const assistantMessage: ChatMessage = {
      id: this.nextMessageId('assistant'),
      role: 'assistant',
      content: cleanedResponse,
      timestamp: new Date(),
      context,
      references,
    };

    const updatedHistory = [...history, userMessage, assistantMessage];
    const maxHistory = config.maxChatHistoryPerSession;
    const boundedHistory =
      updatedHistory.length > maxHistory
        ? updatedHistory.slice(updatedHistory.length - maxHistory)
        : updatedHistory;

    this.chatHistory.set(sessionId, boundedHistory);

    logger.info('Chat response generated', {
      sessionId,
      messageLength: message.length,
      responseLength: cleanedResponse.length,
      references: references.length,
      historyCount: this.chatHistory.get(sessionId)?.length || 0,
    });

    return {
      response: cleanedResponse,
      references,
    };
  }

  async streamMessage(
    sessionId: string,
    message: string,
    context: CodeContext | undefined,
    onChunk: (chunk: string) => void,
    options?: { abortSignal?: AbortSignal }
  ): Promise<ChatResult> {
    const { history, systemPrompt, prompt, references } = this.prepareChatContext(
      sessionId,
      message,
      context
    );

    const stream = await openaiService.generateStreamingCompletion(prompt, systemPrompt, {
      temperature: 0.3,
      maxTokens: 2500,
      abortSignal: options?.abortSignal,
    });

    let fullResponse = '';

    try {
      for await (const chunk of stream) {
        if (options?.abortSignal?.aborted) {
          logger.info('Streaming aborted by client', { sessionId });
          break;
        }

        const delta = chunk.choices[0]?.delta;
        const text = delta?.content || '';

        // Only stream verified content chunks, never internal reasoning thoughts
        if (text) {
          fullResponse += text;
          onChunk(text);
        }
      }
    } catch (err: any) {
      if (options?.abortSignal?.aborted) {
        logger.info('Stream closed on client abort', { sessionId });
      } else {
        throw err;
      }
    }

    const finalResponse =
      cleanRoboticIntroduction(fullResponse) ||
      (options?.abortSignal?.aborted
        ? '[Response stopped by user]'
        : 'No response generated.');

    const userMessage: ChatMessage = {
      id: this.nextMessageId('user'),
      role: 'user',
      content: message,
      timestamp: new Date(),
      context,
      references,
    };

    const assistantMessage: ChatMessage = {
      id: this.nextMessageId('assistant'),
      role: 'assistant',
      content: finalResponse,
      timestamp: new Date(),
      context,
      references,
    };

    const updatedHistory = [...history, userMessage, assistantMessage];
    const maxHistory = config.maxChatHistoryPerSession;
    const boundedHistory =
      updatedHistory.length > maxHistory
        ? updatedHistory.slice(updatedHistory.length - maxHistory)
        : updatedHistory;

    this.chatHistory.set(sessionId, boundedHistory);

    logger.info('Chat stream completed', {
      sessionId,
      messageLength: message.length,
      responseLength: finalResponse.length,
      references: references.length,
      historyCount: this.chatHistory.get(sessionId)?.length || 0,
      aborted: !!options?.abortSignal?.aborted,
    });

    return {
      response: finalResponse,
      references,
    };
  }

  getHistory(sessionId: string): ChatMessage[] {
    const session = sessionService.getSession(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }

    return this.chatHistory.get(sessionId) || [];
  }

  clearHistory(sessionId: string): boolean {
    return this.chatHistory.delete(sessionId);
  }

  getHistoryCount(sessionId: string): number {
    return this.chatHistory.get(sessionId)?.length || 0;
  }

  private buildCodeContext(
    files: Map<string, string>,
    retrievedPaths: string[],
    currentFilePath?: string,
    context?: CodeContext,
    repoOverviewContext?: string
  ): string {
    const blocks: string[] = [];

    // Add repository architecture and metadata overview
    if (repoOverviewContext) {
      blocks.push(`## Repository Architectural Overview:\n${repoOverviewContext}`);
    }

    // Add active file snippet
    if (currentFilePath && files.has(currentFilePath)) {
      const content = files.get(currentFilePath) || '';
      blocks.push(`## Active File: ${currentFilePath}\n\`\`\`\n${this.makeSnippet(content, 2200)}\n\`\`\``);
    }

    // Add retrieved relevant files
    for (const path of retrievedPaths) {
      if (path === currentFilePath) continue;
      const content = files.get(path) || '';
      blocks.push(`## Repository File Context: ${path}\n\`\`\`\n${this.makeSnippet(content, 1200)}\n\`\`\``);
    }

    // Add highlighted user selection
    if (context?.selectedCode) {
      const lineRange = context.lineRange ? `Lines ${context.lineRange.start}-${context.lineRange.end}` : 'Selected snippet';
      blocks.push(`## User Highlighted Code (${context.currentFile || 'active file'} - ${lineRange}):\n\`\`\`\n${context.selectedCode}\n\`\`\``);
    }

    return blocks.join('\n\n');
  }

  private makeSnippet(content: string, maxChars: number): string {
    if (content.length <= maxChars) {
      return content;
    }
    return `${content.slice(0, maxChars)}\n...`;
  }

  private nextMessageId(prefix: 'user' | 'assistant'): string {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

export const chatService = new ChatService();
