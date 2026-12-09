package com.chatsaathi.assistant.leads;

import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.ApiResponse;
import com.chatsaathi.assistant.common.AuditService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/leads")
public class LeadController {
    private static final String STATUSES = "NEW|CONTACTED|QUALIFIED|CONVERTED|LOST";
    private static final String TEMPERATURES = "HOT|WARM|COLD";

    public record LeadDto(UUID id, UUID contactId, String name, String phoneNumber, String enquiry, String source,
                          String status, String notes, String temperature, Instant createdAt, Instant updatedAt) {}

    public record CreateLeadRequest(@Size(max = 150) String name, @Size(max = 30) String phoneNumber,
                                    @Size(max = 4000) String enquiry, @Size(max = 4000) String notes,
                                    @Pattern(regexp = TEMPERATURES) String temperature) {}

    public record UpdateLeadRequest(@Size(max = 150) String name, @Pattern(regexp = STATUSES) String status,
                                    @Size(max = 4000) String enquiry, @Size(max = 4000) String notes,
                                    @Pattern(regexp = TEMPERATURES) String temperature) {}

    private final LeadRepository leads;
    private final AuditService audit;

    public LeadController(LeadRepository leads, AuditService audit) {
        this.leads = leads;
        this.audit = audit;
    }

    @GetMapping
    public ApiResponse<List<LeadDto>> list(@RequestParam(required = false) String status,
                                           @RequestParam(required = false) String temperature) {
        UUID t = CurrentUser.tenantId();
        List<Lead> result = status == null || status.isBlank()
                ? leads.findByTenantIdOrderByCreatedAtDesc(t)
                : leads.findByTenantIdAndStatusOrderByCreatedAtDesc(t, status);
        String temp = Lead.normalizeTemperature(temperature);
        return ApiResponse.ok(result.stream()
                .filter(l -> temp == null || temp.equals(l.temperature))
                .map(LeadController::toDto).toList());
    }

    @PostMapping
    public ApiResponse<LeadDto> create(@Valid @RequestBody CreateLeadRequest req) {
        if (isBlank(req.name()) && isBlank(req.phoneNumber())) throw ApiException.badRequest("Name or phone number is required");
        Lead l = new Lead();
        l.tenantId = CurrentUser.tenantId();
        l.name = req.name();
        l.phoneNumber = req.phoneNumber();
        l.enquiry = req.enquiry();
        l.notes = req.notes();
        if (req.temperature() != null) l.temperature = req.temperature();
        l.source = "MANUAL";
        return ApiResponse.ok(toDto(leads.save(l)));
    }

    @PutMapping("/{id}")
    public ApiResponse<LeadDto> update(@PathVariable UUID id, @Valid @RequestBody UpdateLeadRequest req) {
        Lead l = leads.findByIdAndTenantId(id, CurrentUser.tenantId()).orElseThrow(() -> ApiException.notFound("Lead"));
        if (req.name() != null) l.name = req.name();
        if (req.status() != null) l.status = req.status();
        if (req.enquiry() != null) l.enquiry = req.enquiry();
        if (req.notes() != null) l.notes = req.notes();
        if (req.temperature() != null) l.temperature = req.temperature();
        l.updatedAt = Instant.now();
        return ApiResponse.ok(toDto(leads.save(l)));
    }

    @GetMapping(value = "/export", produces = "text/csv")
    public ResponseEntity<byte[]> export() {
        UUID t = CurrentUser.tenantId();
        StringBuilder sb = new StringBuilder("name,phone_number,enquiry,source,status,temperature,notes,created_at\n");
        for (Lead l : leads.findByTenantIdOrderByCreatedAtDesc(t)) {
            sb.append(csv(l.name)).append(',').append(csv(l.phoneNumber)).append(',').append(csv(l.enquiry)).append(',')
                    .append(csv(l.source)).append(',').append(csv(l.status)).append(',').append(csv(l.temperature)).append(',').append(csv(l.notes)).append(',')
                    .append(l.createdAt).append('\n');
        }
        audit.log(t, CurrentUser.userId(), "LEADS_EXPORTED", null);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"leads.csv\"")
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(sb.toString().getBytes(StandardCharsets.UTF_8));
    }

    /** Quotes values and neutralises spreadsheet formula injection. */
    static String csv(String value) {
        if (value == null) return "";
        String v = value;
        if (!v.isEmpty() && "=+-@\t\r".indexOf(v.charAt(0)) >= 0) v = "'" + v;
        return "\"" + v.replace("\"", "\"\"") + "\"";
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    static LeadDto toDto(Lead l) {
        return new LeadDto(l.id, l.contactId, l.name, l.phoneNumber, l.enquiry, l.source, l.status, l.notes, l.temperature, l.createdAt, l.updatedAt);
    }
}
