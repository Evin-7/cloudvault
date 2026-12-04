package dev.cloudvault.resource;

import dev.cloudvault.entity.Category;
import dev.cloudvault.exception.ApiException;
import dev.cloudvault.service.AuditService;
import dev.cloudvault.service.CurrentActor;
import io.quarkus.security.Authenticated;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Path("/api/v1/categories") @Authenticated @Produces(MediaType.APPLICATION_JSON)
public class CategoryResource {
    @Inject CurrentActor actor;
    @Inject AuditService audit;
    @GET public List<CategoryView> list() { return Category.<Category>find("organization.id = ?1 order by name", actor.organizationId()).list().stream().map(CategoryView::from).toList(); }
    @POST @Consumes(MediaType.APPLICATION_JSON) @RolesAllowed("ADMIN") @Transactional
    public Response create(@Valid CategoryRequest request) {
        String name = request.name().strip();
        if (Category.find("organization.id = ?1 and lower(trim(name)) = ?2", actor.organizationId(), name.toLowerCase(java.util.Locale.ROOT)).firstResult() != null) throw duplicateCategory();
        Category category = new Category(); category.id = UUID.randomUUID(); category.organization = actor.organization(); category.name = name; category.createdAt = Instant.now(); category.persist();
        audit.record(category.organization, actor.user(), actor.user().fullName, "CATEGORY_CREATED", "CATEGORY", category.id, name, "SUCCESS");
        return Response.status(Response.Status.CREATED).entity(CategoryView.from(category)).build();
    }
    private static ApiException duplicateCategory() {
        return new ApiException(Response.Status.CONFLICT, "This category already exists.", java.util.Map.of("name", "This category already exists."));
    }
    public record CategoryRequest(@NotBlank @Size(min = 2, max = 80) String name) {
        public CategoryRequest { name = name == null ? null : name.strip(); }
    }
    public record CategoryView(UUID id, String name) { static CategoryView from(Category category) { return new CategoryView(category.id, category.name); } }
}
