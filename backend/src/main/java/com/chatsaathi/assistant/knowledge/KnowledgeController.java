package com.chatsaathi.assistant.knowledge;

import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.billing.Plan;
import com.chatsaathi.assistant.billing.UsageService;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.ApiResponse;
import com.chatsaathi.assistant.common.AuditService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@RestController
@RequestMapping("/knowledge")
public class KnowledgeController {

    public record DocumentDto(UUID id, String fileName, String sourceType, String processingStatus,
                              String errorMessage, int chunkCount, Instant createdAt) {}

    public record TextRequest(@NotBlank @Size(max = 200) String title, @NotBlank @Size(max = 100_000) String content) {}

    public record FaqRequest(@NotBlank @Size(max = 500) String question, @NotBlank @Size(max = 5000) String answer) {}

    private final KnowledgeDocumentRepository documents;
    private final KnowledgeChunkStore chunks;
    private final KnowledgeProcessor processor;
    private final FileStorage storage;
    private final UsageService usage;
    private final AuditService audit;

    public KnowledgeController(KnowledgeDocumentRepository documents, KnowledgeChunkStore chunks,
                               KnowledgeProcessor processor, FileStorage storage, UsageService usage, AuditService audit) {
        this.documents = documents;
        this.chunks = chunks;
        this.processor = processor;
        this.storage = storage;
        this.usage = usage;
        this.audit = audit;
    }

    @PostMapping("/documents")
    public ApiResponse<DocumentDto> upload(@RequestPart("file") MultipartFile file) throws IOException {
        UUID t = CurrentUser.tenantId();
        String name = file.getOriginalFilename() == null ? "document" : file.getOriginalFilename();
        String ext = name.contains(".") ? name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT) : "";
        String sourceType = switch (ext) {
            case "pdf" -> "PDF";
            case "txt", "md", "csv" -> "TEXT";
            default -> throw ApiException.badRequest("Only PDF, TXT, MD and CSV files are supported");
        };
        if ("PDF".equals(sourceType) && !plan(t).pdfKnowledgeBase) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "PDF knowledge base is available on the Growth plan and above");
        }
        byte[] data = file.getBytes();
        if ("PDF".equals(sourceType) && !startsWith(data, "%PDF")) throw ApiException.badRequest("File is not a valid PDF");
        return ApiResponse.ok(create(t, safeName(name), sourceType, ext, data));
    }

    @PostMapping("/text")
    public ApiResponse<DocumentDto> addText(@Valid @RequestBody TextRequest req) {
        UUID t = CurrentUser.tenantId();
        plan(t);
        return ApiResponse.ok(create(t, safeName(req.title()), "TEXT", "txt",
                (req.title() + "\n\n" + req.content()).getBytes(StandardCharsets.UTF_8)));
    }

    @PostMapping("/faq")
    public ApiResponse<DocumentDto> addFaq(@Valid @RequestBody FaqRequest req) {
        UUID t = CurrentUser.tenantId();
        plan(t);
        String body = "Q: " + req.question().trim() + "\nA: " + req.answer().trim();
        String title = "FAQ: " + (req.question().length() > 80 ? req.question().substring(0, 80) : req.question());
        return ApiResponse.ok(create(t, title, "FAQ", "txt", body.getBytes(StandardCharsets.UTF_8)));
    }

    @GetMapping("/documents")
    public ApiResponse<List<DocumentDto>> list() {
        return ApiResponse.ok(documents.findByTenantIdOrderByCreatedAtDesc(CurrentUser.tenantId()).stream()
                .map(KnowledgeController::toDto).toList());
    }

    @DeleteMapping("/documents/{id}")
    public ApiResponse<Void> delete(@PathVariable UUID id) {
        UUID t = CurrentUser.tenantId();
        KnowledgeDocument doc = documents.findByIdAndTenantId(id, t).orElseThrow(() -> ApiException.notFound("Document"));
        chunks.deleteByDocument(t, id);
        documents.delete(doc);
        if (doc.storageKey != null) storage.delete(doc.storageKey);
        audit.log(t, CurrentUser.userId(), "KNOWLEDGE_DELETED", doc.fileName);
        return ApiResponse.ok(null);
    }

    @PostMapping("/reindex")
    public ApiResponse<String> reindex() {
        UUID t = CurrentUser.tenantId();
        plan(t);
        processor.reindexAsync(t);
        return ApiResponse.ok("Reindexing started");
    }

    @GetMapping("/preview")
    public ApiResponse<List<String>> preview(@RequestParam UUID documentId) {
        UUID t = CurrentUser.tenantId();
        documents.findByIdAndTenantId(documentId, t).orElseThrow(() -> ApiException.notFound("Document"));
        return ApiResponse.ok(chunks.preview(t, documentId, 20));
    }

    private DocumentDto create(UUID tenantId, String fileName, String sourceType, String ext, byte[] data) {
        KnowledgeDocument doc = new KnowledgeDocument();
        doc.tenantId = tenantId;
        doc.fileName = fileName;
        doc.sourceType = sourceType;
        doc.storageKey = storage.save(tenantId, doc.id, ext, data);
        documents.save(doc);
        processor.processAsync(tenantId, doc.id);
        return toDto(doc);
    }

    private Plan plan(UUID tenantId) {
        return usage.activePlan(tenantId)
                .orElseThrow(() -> new ApiException(HttpStatus.PAYMENT_REQUIRED, "Your subscription is not active"));
    }

    private static boolean startsWith(byte[] data, String prefix) {
        byte[] p = prefix.getBytes(StandardCharsets.US_ASCII);
        if (data.length < p.length) return false;
        for (int i = 0; i < p.length; i++) if (data[i] != p[i]) return false;
        return true;
    }

    private static String safeName(String name) {
        String n = name.replaceAll("[\\r\\n\\\\/]+", " ").trim();
        return n.length() > 255 ? n.substring(0, 255) : n;
    }

    static DocumentDto toDto(KnowledgeDocument d) {
        return new DocumentDto(d.id, d.fileName, d.sourceType, d.processingStatus, d.errorMessage, d.chunkCount, d.createdAt);
    }
}
