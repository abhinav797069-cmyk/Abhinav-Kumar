package com.manishpaswan.fuelmanager.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey
import java.math.BigDecimal
import java.math.RoundingMode

object MoneyMath {
    fun roundCurrency(value: Double): Long =
        BigDecimal.valueOf(value).multiply(BigDecimal(100))
            .setScale(0, RoundingMode.HALF_UP).toLong()

    fun paiseToDouble(paise: Long): Double = paise / 100.0
}

@Entity(tableName = "users")
data class UserEntity(
    @PrimaryKey val id: String,
    val name: String,
    val mobile: String,
    val roleId: String,
    val passwordHash: String,
    val pinHash: String,
    val active: Boolean,
    val updatedAt: Long
)

@Entity(tableName = "fuel_sales")
data class FuelSaleEntity(
    @PrimaryKey val id: String,
    val clientMutationId: String,
    val timestamp: Long,
    val businessDate: String,
    val fuelType: String,
    val nozzleId: String,
    val openingMeterMilliLitres: Long,
    val closingMeterMilliLitres: Long,
    val quantityMilliLitres: Long,
    val pricePerLitrePaise: Long,
    val totalAmountPaise: Long,
    val paymentMethod: String,
    val operatorId: String,
    val shiftCode: String,
    val approvalStatus: String,
    val approvedBy: String?,
    val syncState: String,
    val updatedAt: Long
)

@Entity(tableName = "tanks")
data class TankEntity(
    @PrimaryKey val id: String,
    val name: String,
    val fuelType: String,
    val capacityLitres: Double,
    val lowStockThresholdLitres: Double,
    val estimatedStockLitres: Double,
    val physicalMeasuredLitres: Double?,
    val physicalMeasuredAt: Long?,
    val updatedAt: Long
)

@Entity(tableName = "employees")
data class EmployeeEntity(
    @PrimaryKey val id: String,
    val employeeCode: String,
    val name: String,
    val mobile: String,
    val designation: String,
    val payType: String,
    val monthlySalaryPaise: Long,
    val dailyWagePaise: Long,
    val dutyShift: String,
    val photoUri: String?,
    val active: Boolean,
    val advanceBalancePaise: Long
)

@Entity(tableName = "attendance")
data class AttendanceEntity(
    @PrimaryKey val id: String,
    val employeeId: String,
    val date: String,
    val shiftCode: String,
    val checkInTime: String,
    val checkOutTime: String?,
    val status: String,
    val syncState: String
)

@Entity(tableName = "expenses")
data class ExpenseEntity(
    @PrimaryKey val id: String,
    val clientMutationId: String,
    val date: String,
    val category: String,
    val amountPaise: Long,
    val description: String,
    val paymentMethod: String,
    val receiptPhotoUri: String?,
    val submittedBy: String,
    val approvalStatus: String,
    val approvalLevelRequired: String,
    val syncState: String
)

@Entity(tableName = "shift_handovers")
data class ShiftHandoverEntity(
    @PrimaryKey val id: String,
    val shiftDate: String,
    val shiftCode: String,
    val outgoingSupervisor: String,
    val incomingSupervisor: String,
    val totalSalesPaise: Long,
    val cashPaise: Long,
    val upiPaise: Long,
    val cardPaise: Long,
    val pendingIssues: String,
    val status: String,
    val syncState: String
)

@Entity(tableName = "audit_logs")
data class AuditLogEntity(
    @PrimaryKey val id: String,
    val timestamp: Long,
    val actorId: String,
    val actorRole: String,
    val action: String,
    val entityType: String,
    val entityId: String,
    val details: String
)
