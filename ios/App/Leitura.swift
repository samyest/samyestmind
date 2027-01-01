import Foundation
import HealthKit

struct Pagina {
    let novas: [HKSample]
    let apagadas: [UUID]
    let marca: Data
}

protocol Fonte {
    var tipos: [HKSampleType] { get }
    func pagina(_ tipo: HKSampleType, desde: Date, marca: Data?, limite: Int) async throws -> Pagina
}

/// Só lê o app Saúde; nunca grava nele.
final class Leitura: Fonte {
    let loja = HKHealthStore()
    let tipos: [HKSampleType] = Conversao.medidas.map { HKQuantityType($0.tipo) } + [HKCategoryType(.sleepAnalysis), .workoutType()]

    var disponivel: Bool { HKHealthStore.isHealthDataAvailable() }

    /// Diz só que a pergunta já foi feita. O iPhone não revela o que a pessoa respondeu.
    func perguntou() async -> Bool {
        guard disponivel else { return false }
        return (try? await loja.statusForAuthorizationRequest(toShare: [], read: Set(tipos))) == .unnecessary
    }

    func perguntar() async { try? await loja.requestAuthorization(toShare: [], read: Set(tipos)) }

    func pagina(_ tipo: HKSampleType, desde: Date, marca: Data?, limite: Int) async throws -> Pagina {
        let ancora = try marca.flatMap { try NSKeyedUnarchiver.unarchivedObject(ofClass: HKQueryAnchor.self, from: $0) }
        let busca = HKAnchoredObjectQueryDescriptor(
            predicates: [.sample(type: tipo, predicate: HKQuery.predicateForSamples(withStart: desde, end: nil))],
            anchor: ancora, limit: limite
        )
        let r = try await busca.result(for: loja)
        return Pagina(novas: r.addedSamples, apagadas: r.deletedObjects.map(\.uuid),
                      marca: try NSKeyedArchiver.archivedData(withRootObject: r.newAnchor, requiringSecureCoding: true))
    }
}
