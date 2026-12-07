package dev.cloudvault.service;

import dev.cloudvault.exception.ApiException;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import java.net.InetAddress;
import java.net.URI;
import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

@ApplicationScoped
public class SapEndpointPolicy {
    private static final String HUB_HOST = "sandbox.api.sap.com";
    @ConfigProperty(name = "cloudvault.sap.allowed-hosts", defaultValue = "disabled") String allowedHosts;
    @ConfigProperty(name = "cloudvault.sap.allow-private-hosts", defaultValue = "false") boolean allowPrivateHosts;

    public URI validate(String mode, String endpoint) {
        URI uri = parseHttps(endpoint);
        String normalizedHost = normalizedHost(uri);
        if (SapIntegrationConfig.HUB.equals(mode)) {
            if (!HUB_HOST.equals(normalizedHost) || !(uri.getPath().equals("/s4hanacloud") || uri.getPath().equals("/s4hanacloud/"))) throw invalid();
        } else if (SapIntegrationConfig.S4HANA.equals(mode)) {
            requireAllowedHost(normalizedHost);
            if (uri.getPath() != null && !uri.getPath().isEmpty() && !"/".equals(uri.getPath())) throw invalid();
        } else throw invalid();
        validateResolvedHost(normalizedHost);
        return uri;
    }

    /** OAuth token endpoints may include an identity-provider path, but must remain on a server-approved SAP host. */
    public URI validateAuthenticationEndpoint(String mode, String endpoint) {
        URI uri = parseHttps(endpoint);
        String normalizedHost = normalizedHost(uri);
        if (!SapIntegrationConfig.S4HANA.equals(mode)) throw invalid();
        requireAllowedHost(normalizedHost);
        validateResolvedHost(normalizedHost);
        return uri;
    }

    private static URI parseHttps(String endpoint) {
        try {
            if (endpoint == null || endpoint.isBlank() || endpoint.length() > 500) throw invalid();
            URI uri = URI.create(endpoint.strip());
            String host = uri.getHost();
            if (!"https".equalsIgnoreCase(uri.getScheme()) || host == null || uri.getUserInfo() != null
                    || uri.getQuery() != null || uri.getFragment() != null || (uri.getPort() != -1 && uri.getPort() != 443)) throw invalid();
            return uri;
        } catch (ApiException error) { throw error; }
        catch (Exception error) { throw invalid(); }
    }

    private static String normalizedHost(URI uri) {
        String host = uri.getHost();
        if (host == null) throw invalid();
        String normalized = host.toLowerCase(java.util.Locale.ROOT);
        if (normalized.endsWith(".local") || normalized.equals("localhost") || isIpLiteral(normalized)) throw invalid();
        return normalized;
    }

    private void requireAllowedHost(String host) {
        Set<String> hosts = Arrays.stream(allowedHosts.split(",")).map(String::strip)
                .map(s -> s.toLowerCase(java.util.Locale.ROOT)).filter(s -> !s.isBlank()).collect(Collectors.toSet());
        if (!hosts.contains(host)) throw new ApiException(Response.Status.BAD_REQUEST, "This SAP host is not on the server allowlist.");
    }

    private void validateResolvedHost(String host) {
        try {
            for (InetAddress address : InetAddress.getAllByName(host)) {
                if (address.isAnyLocalAddress() || address.isLoopbackAddress() || address.isLinkLocalAddress()
                        || address.isMulticastAddress() || (address.isSiteLocalAddress() && !allowPrivateHosts)) throw invalid();
            }
        } catch (ApiException error) { throw error; }
        catch (Exception error) { throw invalid(); }
    }

    public URI validateContinuation(String mode, String endpoint, String nextLink) {
        URI base = validate(mode, endpoint);
        try {
            URI next = URI.create(nextLink);
            if (!"https".equalsIgnoreCase(next.getScheme()) || !base.getHost().equalsIgnoreCase(next.getHost())
                    || effectivePort(base) != effectivePort(next) || next.getUserInfo() != null || next.getFragment() != null
                    || !next.getPath().startsWith(base.getPath().replaceAll("/$", "") + "/sap/opu/odata")) throw invalid();
            return next;
        } catch (ApiException error) { throw error; }
        catch (Exception error) { throw invalid(); }
    }

    private static int effectivePort(URI uri) { return uri.getPort() == -1 ? 443 : uri.getPort(); }
    private static boolean isIpLiteral(String host) { return host.indexOf(':') >= 0 || host.matches("[0-9.]+"); }
    private static ApiException invalid() { return new ApiException(Response.Status.BAD_REQUEST, "Enter an approved HTTPS SAP endpoint."); }
}
